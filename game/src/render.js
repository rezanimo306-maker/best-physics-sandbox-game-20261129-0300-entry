// render.js — canvas rendering for GRAVITY FORGE: gradient sky, parallax
// hills, soft shadows, material-styled bodies, joints, particles, shake.
import { MATERIALS, VIEW_W, VIEW_H, GROUND_Y, TARGET_ZONE, TOWER_TARGET_PX, TOWER_LINE_Y } from './world.js';

export class Particles {
  constructor() { this.list = []; }
  burst(x, y, n, color, speed = 220, life = 0.6, size = 4) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random() * 0.7);
      this.list.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60,
        life: life * (0.5 + Math.random() * 0.8), age: 0, color, size: size * (0.5 + Math.random()),
      });
    }
  }
  update(dt) {
    for (const p of this.list) {
      p.age += dt; p.vy += 500 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    }
    this.list = this.list.filter((p) => p.age < p.life);
  }
  draw(ctx) {
    for (const p of this.list) {
      const t = 1 - p.age / p.life;
      ctx.globalAlpha = Math.max(0, t);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * t + 0.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

const clouds = [];
for (let i = 0; i < 7; i++) {
  clouds.push({ x: (i * 197) % VIEW_W, y: 40 + (i * 53) % 130, s: 0.7 + (i % 3) * 0.35, v: 4 + i });
}

export function drawBackground(ctx, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  sky.addColorStop(0, '#3d7ac8'); sky.addColorStop(0.55, '#7fb2e5'); sky.addColorStop(1, '#cfe8f7');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Sun with glow.
  const sun = ctx.createRadialGradient(1140, 92, 8, 1140, 92, 120);
  sun.addColorStop(0, 'rgba(255,236,160,0.95)'); sun.addColorStop(0.35, 'rgba(255,220,110,0.55)'); sun.addColorStop(1, 'rgba(255,220,110,0)');
  ctx.fillStyle = sun; ctx.fillRect(1000, 0, 280, 240);
  ctx.fillStyle = '#ffe98a';
  ctx.beginPath(); ctx.arc(1140, 92, 34, 0, Math.PI * 2); ctx.fill();
  // Drifting clouds.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const c of clouds) {
    const x = ((c.x + time * c.v) % (VIEW_W + 240)) - 120;
    ctx.beginPath();
    ctx.arc(x, c.y, 26 * c.s, 0, Math.PI * 2);
    ctx.arc(x + 30 * c.s, c.y + 4, 20 * c.s, 0, Math.PI * 2);
    ctx.arc(x - 30 * c.s, c.y + 5, 18 * c.s, 0, Math.PI * 2);
    ctx.fill();
  }
  // Parallax hills (two layers).
  drawHills(ctx, '#7fae6d', 470, 46, 0.0022, 0);
  drawHills(ctx, '#5d9450', 545, 34, 0.0034, 2.1);
  // Ground.
  ctx.fillStyle = '#6d4c2f'; ctx.fillRect(0, GROUND_Y, VIEW_W, VIEW_H - GROUND_Y);
  ctx.fillStyle = '#7ec850'; ctx.fillRect(0, GROUND_Y, VIEW_W, 12);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  for (let x = 0; x < VIEW_W; x += 64) ctx.fillRect(x, GROUND_Y + 14, 30, VIEW_H - GROUND_Y - 14);
}

function drawHills(ctx, color, baseY, amp, freq, phase) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(0, GROUND_Y);
  for (let x = 0; x <= VIEW_W; x += 16) {
    ctx.lineTo(x, baseY - Math.abs(Math.sin(x * freq + phase)) * amp - Math.sin(x * freq * 2.7 + phase) * amp * 0.3);
  }
  ctx.lineTo(VIEW_W, GROUND_Y); ctx.closePath(); ctx.fill();
}

function drawShadow(ctx, body) {
  const h = Math.max(0, GROUND_Y - body.pos.y);
  const t = Math.max(0, 1 - h / 520);
  if (t <= 0) return;
  const w = body.shape.kind === 'circle' ? body.shape.r : Math.max(body.shape.hw, body.shape.hh);
  ctx.fillStyle = `rgba(20,30,10,${0.28 * t})`;
  ctx.beginPath();
  ctx.ellipse(body.pos.x, GROUND_Y + 7, w * (0.6 + 0.5 * t), 5 + 3 * t, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawBody(ctx, body) {
  const m = MATERIALS[body.material] || MATERIALS.wood;
  ctx.save();
  ctx.translate(body.pos.x, body.pos.y);
  ctx.rotate(body.angle);
  if (body.shape.kind === 'circle') {
    const r = body.shape.r;
    if (body.isBalloon) {
      ctx.fillStyle = body.color;
      ctx.beginPath(); ctx.ellipse(0, -2, r * 0.86, r, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = m.edge; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.ellipse(-r * 0.3, -r * 0.4, r * 0.22, r * 0.34, -0.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = m.edge;
      ctx.beginPath(); ctx.moveTo(-4, r - 2); ctx.lineTo(4, r - 2); ctx.lineTo(0, r + 6); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#333'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(0, r + 6); ctx.quadraticCurveTo(6, r + 22, 0, r + 38); ctx.stroke();
    } else if (body.isBomb) {
      ctx.fillStyle = body.color;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = m.edge; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#ffcf3f';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c22c2c'; ctx.font = `bold ${r * 0.8}px sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', 0, 1);
      ctx.fillStyle = '#555'; ctx.fillRect(-4, -r - 7, 8, 8);
      ctx.strokeStyle = '#d8a03c'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, -r - 7); ctx.quadraticCurveTo(10, -r - 18, 16, -r - 12); ctx.stroke();
    } else if (body.isWheel) {
      ctx.fillStyle = '#26262b';
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#aeb9cc';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#5d6a82'; ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI;
        ctx.beginPath(); ctx.moveTo(-Math.cos(a) * r * 0.5, -Math.sin(a) * r * 0.5);
        ctx.lineTo(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5); ctx.stroke();
      }
      ctx.fillStyle = '#3c465c';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2); ctx.fill();
    } else {
      const grad = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.2, 0, 0, r);
      grad.addColorStop(0, '#ffffff55'); grad.addColorStop(0.25, body.color); grad.addColorStop(1, m.edge);
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = m.edge; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.arc(-r * 0.35, -r * 0.4, r * 0.16, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    const { hw, hh } = body.shape;
    ctx.fillStyle = body.color;
    ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
    ctx.strokeStyle = m.edge; ctx.lineWidth = 2.5;
    ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
    if (body.material === 'wood') {
      ctx.strokeStyle = 'rgba(120,72,20,0.45)'; ctx.lineWidth = 1.4;
      const lines = Math.max(1, Math.floor(hh / 9));
      for (let i = 1; i <= lines; i++) {
        const y = -hh + (2 * hh * i) / (lines + 1);
        ctx.beginPath(); ctx.moveTo(-hw + 3, y);
        ctx.bezierCurveTo(-hw / 2, y + 2, hw / 2, y - 2, hw - 3, y); ctx.stroke();
      }
    } else if (body.material === 'metal') {
      ctx.fillStyle = m.edge;
      for (const [cx, cy] of [[-hw + 7, -hh + 7], [hw - 7, -hh + 7], [-hw + 7, hh - 7], [hw - 7, hh - 7]]) {
        ctx.beginPath(); ctx.arc(cx, cy, 2.6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(-hw, -hh, hw * 2, hh * 0.5);
    } else if (body.material === 'stone') {
      ctx.strokeStyle = 'rgba(60,55,45,0.5)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(-hw + 4, -hh + 4); ctx.lineTo(0, 0); ctx.lineTo(hw - 6, -hh + 8); ctx.stroke();
    }
    if (body.isStatic) {
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
    }
  }
  ctx.restore();
}

export function drawJoint(ctx, joint) {
  const pa = joint.worldAnchorA(), pb = joint.worldAnchorB();
  if (joint.kind === 'spring') {
    // Zig-zag coil between the anchors.
    const dx = pb.x - pa.x, dy = pb.y - pa.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len, px = -uy, py = ux;
    const coils = Math.max(4, Math.floor(len / 16));
    ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(pa.x, pa.y);
    for (let i = 1; i < coils; i++) {
      const t = i / coils, off = (i % 2 ? 1 : -1) * 7;
      ctx.lineTo(pa.x + dx * t + px * off, pa.y + dy * t + py * off);
    }
    ctx.lineTo(pb.x, pb.y); ctx.stroke();
  } else if (joint.kind === 'rope') {
    ctx.strokeStyle = '#7a5c33'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
  } else {
    // Pin: small bolt at each anchor.
    for (const p of [pa, pb]) {
      ctx.fillStyle = '#ffd75e';
      ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#7a4d00'; ctx.lineWidth = 1.6; ctx.stroke();
    }
  }
}

// Challenge overlays: tower height lines, catapult target zone, banner.
export function drawTowerLines(ctx, state) {
  // Star thresholds as faint lines, the 400px goal as a bold dashed line.
  for (const px of [200, 300]) {
    const y = GROUND_Y - px;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 7]);
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(VIEW_W, y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.fillText(`★ ${px}px`, 10, y - 3);
  }
  ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 2.5;
  ctx.setLineDash([12, 7]);
  ctx.beginPath(); ctx.moveTo(0, TOWER_LINE_Y); ctx.lineTo(VIEW_W, TOWER_LINE_Y); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
  ctx.fillText(`★ TARGET ${TOWER_TARGET_PX}px`, 10, TOWER_LINE_Y - 4);
  // Best-height marker.
  if (state && state.towerBestPx > 0) {
    const y = GROUND_Y - state.towerBestPx;
    ctx.strokeStyle = 'rgba(80,255,140,0.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(VIEW_W, y); ctx.stroke();
    ctx.fillStyle = '#50ff8c';
    ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'right';
    ctx.fillText(`BEST ${state.towerBestPx}px`, VIEW_W - 10, y - 4);
  }
}

export function drawTargetZone(ctx, hit) {
  const z = TARGET_ZONE;
  const x0 = z.x - z.w / 2, y0 = z.y - z.h / 2;
  ctx.fillStyle = hit ? 'rgba(80,255,140,0.35)' : 'rgba(255,93,93,0.28)';
  ctx.fillRect(x0, y0, z.w, z.h);
  ctx.strokeStyle = hit ? '#50ff8c' : '#ff5d5d'; ctx.lineWidth = 3;
  ctx.strokeRect(x0, y0, z.w, z.h);
  // Bullseye rings at the zone centre.
  for (const r of [26, 17, 8]) {
    ctx.strokeStyle = hit ? '#50ff8c' : '#ff5d5d'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(z.x, z.y, r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = hit ? '#50ff8c' : '#ff5d5d';
  ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
  ctx.fillText(hit ? 'TARGET HIT!' : 'TARGET', z.x, y0 - 6);
}

export function drawBanner(ctx, state) {
  const w = 560, h = 96, x = (VIEW_W - w) / 2, y = 64;
  ctx.fillStyle = 'rgba(16,20,31,0.88)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 3; ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 38px sans-serif';
  ctx.fillText(state.bannerText, VIEW_W / 2, y + 34);
  ctx.fillStyle = '#e8ecf4';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText(state.bannerSub, VIEW_W / 2, y + 70);
}

export function renderScene(ctx, world, view) {
  ctx.save();
  if (view.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * view.shake, (Math.random() - 0.5) * view.shake);
  }
  drawBackground(ctx, world.time);
  const ch = view.challenge;
  if (ch && ch.mode === 'tower') drawTowerLines(ctx, ch);
  if (ch && ch.mode === 'target') drawTargetZone(ctx, ch.targetHit);
  for (const b of world.bodies) if (!b.isStatic) drawShadow(ctx, b);
  for (const b of world.bodies) drawBody(ctx, b);
  for (const j of world.joints) drawJoint(ctx, j);
  // Hover / selection highlight.
  if (view.hover && !view.hover.dead) {
    const b = view.hover;
    ctx.strokeStyle = 'rgba(255,215,94,0.9)'; ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    if (b.shape.kind === 'circle') {
      ctx.beginPath(); ctx.arc(b.pos.x, b.pos.y, b.shape.r + 4, 0, Math.PI * 2); ctx.stroke();
    } else {
      ctx.save(); ctx.translate(b.pos.x, b.pos.y); ctx.rotate(b.angle);
      ctx.strokeRect(-b.shape.hw - 4, -b.shape.hh - 4, b.shape.hw * 2 + 8, b.shape.hh * 2 + 8);
      ctx.restore();
    }
    ctx.setLineDash([]);
  }
  // Pending joint anchor marker.
  if (view.pendingAnchor) {
    const p = view.pendingAnchor.point;
    ctx.fillStyle = '#ff5d5d';
    ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,93,93,0.6)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(view.mouse.x, view.mouse.y); ctx.stroke();
  }
  // Mouse spring line while dragging.
  if (view.drag) {
    const b = view.drag.body;
    const anchor = {
      x: b.pos.x + (view.drag.local.x * b.cos - view.drag.local.y * b.sin),
      y: b.pos.y + (view.drag.local.x * b.sin + view.drag.local.y * b.cos),
    };
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(anchor.x, anchor.y); ctx.lineTo(view.mouse.x, view.mouse.y); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(view.mouse.x, view.mouse.y, 4, 0, Math.PI * 2); ctx.fill();
  }
  view.particles.draw(ctx);
  if (ch && ch.bannerText && world.time < ch.bannerUntil) drawBanner(ctx, ch);
  ctx.restore();
}

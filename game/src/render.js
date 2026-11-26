// Sky Courier — the renderer: a small software 3D engine on Canvas 2D.
// One job: turn the world (terrain, runway, rings, plane, clouds) into a
// picture, from either the chase camera or the cockpit, plus the menu scene.

import { PALETTE, WORLD, RING_RADIUS } from './config.js';
import { heightAt, terrainColor, isOnRunway, riverCentreX, riverStrip } from './terrain.js';
import { planeFaces, propellerState } from './aircraft.js';
import { frameVectors, forwardVector } from './physics.js';
import { predictCrateLanding } from './missions.js';
import { clamp } from './random.js';

const SUN_DIR = normalise({ x: -0.55, y: 0.62, z: -0.35 }); // late-afternoon sun

function normalise(v) {
  const l = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}

function sub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function dot(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function cross(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

// Camera basis from eye, target and roll (radians, around the view axis).
export function makeCamera(eye, target, roll, w, h, fovDegrees) {
  const f = normalise(sub(target, eye));
  const up0 = { x: 0, y: 1, z: 0 };
  let r = normalise(cross(up0, f));
  let u = cross(f, r);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const r2 = {
    x: r.x * cr + u.x * sr,
    y: r.y * cr + u.y * sr,
    z: r.z * cr + u.z * sr,
  };
  const u2 = {
    x: u.x * cr - r.x * sr,
    y: u.y * cr - r.y * sr,
    z: u.z * cr - r.z * sr,
  };
  const focal = h / 2 / Math.tan(((fovDegrees / 2) * Math.PI) / 180);
  return { eye, f, r: r2, u: u2, focal, w, h, near: 0.6 };
}

export function project(cam, p) {
  const v = sub(p, cam.eye);
  const cx = dot(v, cam.r);
  const cy = dot(v, cam.u);
  const cz = dot(v, cam.f);
  if (cz < cam.near) return null;
  const s = cam.focal / cz;
  return { x: cam.w / 2 + cx * s, y: cam.h / 2 - cy * s, d: cz };
}

// Chase camera: behind and above the plane, rolling with it a little.
export function chaseCamera(s, w, h, fovDegrees) {
  const { f } = frameVectors(s.heading, s.pitch, s.roll);
  const eye = {
    x: s.x - f.x * 16,
    y: s.y - f.y * 16 + 4.5,
    z: s.z - f.z * 16,
  };
  const ground = heightAt(eye.x, eye.z) + 2;
  if (eye.y < ground) eye.y = ground;
  const target = { x: s.x + f.x * 26, y: s.y + f.y * 26 + 1, z: s.z + f.z * 26 };
  return makeCamera(eye, target, s.roll * 0.45, w, h, fovDegrees);
}

// Cockpit camera: at the pilot's head, looking down the nose.
export function cockpitCamera(s, w, h, fovDegrees) {
  const { f, u } = frameVectors(s.heading, s.pitch, s.roll);
  const eye = {
    x: s.x + f.x * 1.4 + u.x * 1.15,
    y: s.y + f.y * 1.4 + u.y * 1.15,
    z: s.z + f.z * 1.4 + u.z * 1.15,
  };
  const target = { x: s.x + f.x * 120, y: s.y + f.y * 120, z: s.z + f.z * 120 };
  return makeCamera(eye, target, s.roll, w, h, fovDegrees);
}

function drawSky(ctx, cam, w, h) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, PALETTE.skyTop);
  grad.addColorStop(0.55, PALETTE.skyMid);
  grad.addColorStop(1, PALETTE.skyHorizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  // Sun disc + glow, placed by projecting a far point along SUN_DIR.
  const sunPoint = {
    x: cam.eye.x + SUN_DIR.x * 4000,
    y: cam.eye.y + SUN_DIR.y * 4000,
    z: cam.eye.z + SUN_DIR.z * 4000,
  };
  const sp = project(cam, sunPoint);
  if (sp) {
    ctx.save();
    ctx.fillStyle = PALETTE.sunGlow;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 90, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// One terrain quad: four world corners, filled with the terrain colour.
function drawQuad(ctx, cam, corners, color) {
  const pts = [];
  for (const c of corners) {
    const p = project(cam, c);
    if (!p) return;
    pts.push(p);
  }
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fill();
}

function terrainQuads(cx, cz, cell, half, out) {
  const x0 = Math.floor((cx - half) / cell) * cell;
  const z0 = Math.floor((cz - half) / cell) * cell;
  const n = Math.ceil((half * 2) / cell);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = x0 + i * cell;
      const z = z0 + j * cell;
      const h00 = heightAt(x, z);
      const h10 = heightAt(x + cell, z);
      const h01 = heightAt(x, z + cell);
      const h11 = heightAt(x + cell, z + cell);
      const hm = (h00 + h10 + h01 + h11) / 4;
      const slope = Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00)) / cell;
      const midX = x + cell / 2;
      const midZ = z + cell / 2;
      const dx = midX - cx;
      const dz = midZ - cz;
      out.push({
        depth: dx * dx + dz * dz,
        color: terrainColor(midX, midZ, hm, slope),
        corners: [
          { x, y: h00, z },
          { x: x + cell, y: h10, z },
          { x: x + cell, y: h11, z: z + cell },
          { x, y: h01, z: z + cell },
        ],
      });
    }
  }
}

function drawTerrain(ctx, cam, focus) {
  const quads = [];
  terrainQuads(focus.x, focus.z, 34, 620, quads);
  terrainQuads(focus.x, focus.z, 130, 2400, quads);
  quads.sort((a, b) => b.depth - a.depth);
  for (const q of quads) drawQuad(ctx, cam, q.corners, q.color);
  // Aerial haze toward the horizon.
  const haze = ctx.createLinearGradient(0, 0, 0, ctx.canvas.height);
  haze.addColorStop(0, 'rgba(246, 207, 150, 0.20)');
  haze.addColorStop(0.55, 'rgba(246, 207, 150, 0.0)');
  haze.addColorStop(1, 'rgba(246, 207, 150, 0.0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
}

function drawRunway(ctx, cam) {
  const hw = WORLD.runwayHalfWidth;
  const hl = WORLD.runwayHalfLength;
  const y = WORLD.runwayElevation + 0.25;
  drawQuad(
    ctx,
    cam,
    [
      { x: -hw, y, z: -hl },
      { x: hw, y, z: -hl },
      { x: hw, y, z: hl },
      { x: -hw, y, z: hl },
    ],
    PALETTE.runway,
  );
  // Centreline dashes.
  for (let z = -hl + 30; z < hl - 10; z += 60) {
    drawQuad(
      ctx,
      cam,
      [
        { x: -1.2, y: y + 0.05, z },
        { x: 1.2, y: y + 0.05, z },
        { x: 1.2, y: y + 0.05, z: z + 28 },
        { x: -1.2, y: y + 0.05, z: z + 28 },
      ],
      PALETTE.runwayEdge,
    );
  }
  // Threshold bars at both ends.
  for (const zend of [-hl + 8, hl - 26]) {
    for (let k = -2; k <= 2; k++) {
      drawQuad(
        ctx,
        cam,
        [
          { x: k * 6 - 2, y: y + 0.05, z: zend },
          { x: k * 6 + 2, y: y + 0.05, z: zend },
          { x: k * 6 + 2, y: y + 0.05, z: zend + 18 },
          { x: k * 6 - 2, y: y + 0.05, z: zend + 18 },
        ],
        PALETTE.runwayEdge,
      );
    }
  }
}

function drawRiver(ctx, cam, focus) {
  const pts = riverStrip(focus.z - 2400, focus.z + 2400, 80);
  ctx.fillStyle = PALETTE.water;
  for (let i = 0; i + 3 < pts.length; i += 2) {
    drawQuad(ctx, cam, [pts[i], pts[i + 1], pts[i + 3], pts[i + 2]], PALETTE.water);
  }
}

function drawTrees(ctx, cam, trees, focus) {
  const items = [];
  for (const t of trees) {
    const dx = t.x - focus.x;
    const dz = t.z - focus.z;
    const d2 = dx * dx + dz * dz;
    if (d2 > 1500 * 1500) continue;
    const base = project(cam, { x: t.x, y: t.y, z: t.z });
    if (!base) continue;
    items.push({ t, base, d2 });
  }
  items.sort((a, b) => b.d2 - a.d2);
  for (const { t, base } of items) {
    const apex = project(cam, { x: t.x + t.lean, y: t.y + t.size, z: t.z });
    if (!apex) continue;
    const halfW = Math.max(1.5, (t.size * 0.42 * cam.focal) / base.d);
    ctx.fillStyle = PALETTE.forestDark;
    ctx.beginPath();
    ctx.moveTo(base.x - halfW, base.y);
    ctx.lineTo(apex.x, apex.y);
    ctx.lineTo(base.x + halfW, base.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.forest;
    ctx.beginPath();
    ctx.moveTo(base.x - halfW * 0.55, base.y - (base.y - apex.y) * 0.25);
    ctx.lineTo(apex.x, apex.y);
    ctx.lineTo(base.x + halfW * 0.45, base.y - (base.y - apex.y) * 0.25);
    ctx.closePath();
    ctx.fill();
  }
}

function drawClouds(ctx, cam, clouds, focus) {
  const items = [];
  for (const c of clouds) {
    const dx = c.x - focus.x;
    const dz = c.z - focus.z;
    const d2 = dx * dx + dz * dz;
    if (d2 > 3200 * 3200) continue;
    const p = project(cam, { x: c.x, y: c.y, z: c.z });
    if (!p) continue;
    items.push({ c, p, d2 });
  }
  items.sort((a, b) => b.d2 - a.d2);
  ctx.save();
  for (const { c, p } of items) {
    const scale = cam.focal / p.d;
    for (const puff of c.puffs) {
      const px = p.x + puff.dx * scale;
      const py = p.y - puff.dy * scale;
      const r = Math.max(2, puff.r * scale);
      const grad = ctx.createRadialGradient(px, py, 0, px, py, r);
      grad.addColorStop(0, 'rgba(255,255,255,0.85)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawRings(ctx, cam, mission, time) {
  if (!mission.rings) return;
  for (let i = 0; i < mission.rings.length; i++) {
    const ring = mission.rings[i];
    const isNext = i === mission.nextRing;
    if (ring.passed && !isNext) continue;
    const pulse = isNext ? 1 + 0.05 * Math.sin(time * 4) : 1;
    const radius = RING_RADIUS * pulse;
    const pts = [];
    let ok = true;
    for (let k = 0; k <= 28; k++) {
      const a = (k / 28) * Math.PI * 2;
      const p = project(cam, {
        x: ring.x + Math.cos(a) * radius,
        y: ring.y + Math.sin(a) * radius,
        z: ring.z,
      });
      if (!p) {
        ok = false;
        break;
      }
      pts.push(p);
    }
    if (!ok || pts.length < 4) continue;
    const dist = Math.hypot(ring.x - cam.eye.x, ring.y - cam.eye.y, ring.z - cam.eye.z);
    const width = clamp(900 / dist, 2, 14);
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = ring.passed ? PALETTE.ringDone : PALETTE.ringGlow;
    ctx.lineWidth = width * 2.6;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const p of pts) ctx.lineTo(p.x, p.y);
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = ring.passed ? PALETTE.ringDone : PALETTE.ring;
    ctx.lineWidth = width;
    ctx.stroke();
    // Next-ring beacon: a small floating tag.
    if (isNext) {
      const top = project(cam, { x: ring.x, y: ring.y + radius + 14, z: ring.z });
      if (top) {
        ctx.fillStyle = PALETTE.ring;
        ctx.font = '700 15px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`RING ${i + 1}`, top.x, top.y);
      }
    }
    ctx.restore();
  }
}

function drawDropZones(ctx, cam, mission, time) {
  if (!mission.zones) return;
  for (const zone of mission.zones) {
    if (zone.done) continue;
    // Ground circle.
    const pts = [];
    let ok = true;
    for (let k = 0; k <= 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      const x = zone.x + Math.cos(a) * 26;
      const z = zone.z + Math.sin(a) * 26;
      const p = project(cam, { x, y: heightAt(x, z) + 1.5, z });
      if (!p) {
        ok = false;
        break;
      }
      pts.push(p);
    }
    if (ok) {
      ctx.save();
      ctx.strokeStyle = PALETTE.hudAmber;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (const p of pts) ctx.lineTo(p.x, p.y);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 201, 60, 0.12)';
      ctx.fill();
      ctx.restore();
    }
    // Smoke column rising over the zone.
    for (let k = 0; k < 5; k++) {
      const sy = zone.y + 12 + k * 16 + Math.sin(time * 0.8 + k) * 3;
      const sp = project(cam, { x: zone.x + Math.sin(time + k * 2) * 4, y: sy, z: zone.z });
      if (!sp) continue;
      const r = clamp(500 / sp.d, 3, 22) * (1 + k * 0.35);
      ctx.save();
      ctx.fillStyle = `rgba(230, 230, 230, ${0.5 - k * 0.08})`;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    const label = project(cam, { x: zone.x, y: zone.y + 100, z: zone.z });
    if (label) {
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(zone.name.toUpperCase(), label.x, label.y);
      ctx.restore();
    }
  }
}

// Bombsight: in the supply mission, mark where a crate released right now
// would land, so the pilot can time the drop instead of guessing.
function drawBombsight(ctx, cam, s, mission, time) {
  if (!mission || mission.id !== 'supply' || mission.dropsLeft <= 0) return;
  const zone = mission.zones.find((z) => !z.done);
  if (!zone) return;
  const landing = predictCrateLanding(s);
  const d = Math.hypot(landing.x - zone.x, landing.z - zone.z);
  if (d > 500) return;
  const y = heightAt(landing.x, landing.z) + 2;
  const p = project(cam, { x: landing.x, y, z: landing.z });
  if (!p) return;
  const r = clamp(420 / p.d, 4, 26) * (1 + 0.12 * Math.sin(time * 5));
  const onTarget = d <= 30;
  ctx.save();
  ctx.strokeStyle = onTarget ? PALETTE.hudGreen : PALETTE.hudAmber;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(p.x - r - 6, p.y);
  ctx.lineTo(p.x - r + 4, p.y);
  ctx.moveTo(p.x + r - 4, p.y);
  ctx.lineTo(p.x + r + 6, p.y);
  ctx.moveTo(p.x, p.y - r - 6);
  ctx.lineTo(p.x, p.y - r + 4);
  ctx.moveTo(p.x, p.y + r - 4);
  ctx.lineTo(p.x, p.y + r + 6);
  ctx.stroke();
  if (onTarget) {
    ctx.fillStyle = PALETTE.hudGreen;
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DROP!', p.x, p.y - r - 10);
  }
  ctx.restore();
}

// Crates in the air (with parachutes) and on the ground.
function drawCrates(ctx, cam, mission) {
  if (!mission.crates) return;
  for (const crate of mission.crates) {
    const p = project(cam, { x: crate.x, y: crate.y, z: crate.z });
    if (!p) continue;
    const s = clamp(320 / p.d, 2, 26);
    if (crate.chute && !crate.landed) {
      const top = project(cam, { x: crate.x, y: crate.y + 7, z: crate.z });
      if (top) {
        ctx.save();
        ctx.fillStyle = 'rgba(255, 93, 93, 0.85)';
        ctx.beginPath();
        ctx.arc(top.x, top.y, s * 1.5, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(40,40,40,0.7)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(top.x - s * 1.5, top.y);
        ctx.lineTo(p.x, p.y);
        ctx.moveTo(top.x + s * 1.5, top.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.save();
    ctx.fillStyle = '#8a6b3a';
    ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    ctx.strokeStyle = '#5d4522';
    ctx.lineWidth = 1;
    ctx.strokeRect(p.x - s / 2, p.y - s / 2, s, s);
    ctx.restore();
  }
}

const colorCache = new Map();
function shade(hex, factor) {
  const key = hex + '|' + factor.toFixed(2);
  let out = colorCache.get(key);
  if (out) return out;
  let r;
  let g;
  let b;
  if (hex[0] === '#') {
    r = parseInt(hex.slice(1, 3), 16);
    g = parseInt(hex.slice(3, 5), 16);
    b = parseInt(hex.slice(5, 7), 16);
  } else {
    out = hex;
    colorCache.set(key, out);
    return out;
  }
  r = clamp(Math.round(r * factor), 0, 255);
  g = clamp(Math.round(g * factor), 0, 255);
  b = clamp(Math.round(b * factor), 0, 255);
  out = `rgb(${r},${g},${b})`;
  colorCache.set(key, out);
  return out;
}

// The plane, as shaded polygons sorted far-to-near, plus the propeller.
function drawPlane(ctx, cam, s, time) {
  const { f, r, u } = frameVectors(s.heading, s.pitch, s.roll);
  const origin = { x: s.x, y: s.y, z: s.z };
  const toWorld = (v) => ({
    x: origin.x + r.x * v[0] + u.x * v[1] + f.x * v[2],
    y: origin.y + r.y * v[0] + u.y * v[1] + f.y * v[2],
    z: origin.z + r.z * v[0] + u.z * v[1] + f.z * v[2],
  });
  const faces = planeFaces(s.gearDown);
  // Propeller first: it sits at the nose, so the fuselage occludes it
  // from a chase view and only its rim shows past the silhouette.
  const prop = propellerState(time, s.throttle);
  const hub = toWorld([0, 0.1, 4.65]);
  const hubP = project(cam, hub);
  if (hubP) {
    const discR = clamp((1.15 * cam.focal) / hubP.d, 2, 90);
    ctx.save();
    ctx.fillStyle = `rgba(210, 215, 220, ${0.10 + prop.spin * 0.12})`;
    ctx.beginPath();
    ctx.arc(hubP.x, hubP.y, discR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(30, 32, 36, 0.85)';
    ctx.lineWidth = Math.max(2, discR * 0.09);
    for (const a of [prop.angle, prop.angle + Math.PI]) {
      ctx.beginPath();
      ctx.moveTo(hubP.x, hubP.y);
      ctx.lineTo(hubP.x + Math.cos(a) * discR, hubP.y + Math.sin(a) * discR);
      ctx.stroke();
    }
    ctx.fillStyle = '#22252a';
    ctx.beginPath();
    ctx.arc(hubP.x, hubP.y, Math.max(2, discR * 0.12), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const drawn = [];
  for (const face of faces) {
    const world = face.verts.map(toWorld);
    const pts = [];
    let depth = 0;
    let ok = true;
    for (const wv of world) {
      const p = project(cam, wv);
      if (!p) {
        ok = false;
        break;
      }
      pts.push(p);
      depth += p.d;
    }
    if (!ok) continue;
    // Lambert shading from the face normal.
    const e1 = sub(world[1], world[0]);
    const e2 = sub(world[2], world[0]);
    const n = normalise(cross(e1, e2));
    const light = 0.62 + 0.38 * Math.abs(dot(n, SUN_DIR));
    drawn.push({ pts, color: shade(face.color, light), depth: depth / world.length });
  }
  drawn.sort((a, b) => b.depth - a.depth);
  for (const d of drawn) {
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.moveTo(d.pts[0].x, d.pts[0].y);
    for (let i = 1; i < d.pts.length; i++) ctx.lineTo(d.pts[i].x, d.pts[i].y);
    ctx.closePath();
    ctx.fill();
  }
}

// Flight-path marker: where the nose is actually taking the plane.
export function drawFlightPathMarker(ctx, cam, s) {
  const f = forwardVector(s.heading, s.pitch);
  const p = project(cam, { x: s.x + f.x * 220, y: s.y + f.y * 220, z: s.z + f.z * 220 });
  if (!p) return;
  ctx.save();
  ctx.strokeStyle = PALETTE.hudGreen;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(p.x - 14, p.y);
  ctx.lineTo(p.x - 5, p.y);
  ctx.moveTo(p.x + 5, p.y);
  ctx.lineTo(p.x + 14, p.y);
  ctx.moveTo(p.x, p.y - 14);
  ctx.lineTo(p.x, p.y - 5);
  ctx.stroke();
  ctx.restore();
}

// Full 3D scene for one frame. `view` is 'chase' or 'cockpit'.
export function drawScene(ctx, s, mission, view, time, scenery) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const cam =
    view === 'cockpit'
      ? cockpitCamera(s, w, h, 68)
      : chaseCamera(s, w, h, 68);
  const focus = { x: s.x, z: s.z };
  drawSky(ctx, cam, w, h);
  drawTerrain(ctx, cam, focus);
  drawRiver(ctx, cam, focus);
  drawRunway(ctx, cam);
  drawClouds(ctx, cam, scenery.clouds, focus);
  drawTrees(ctx, cam, scenery.trees, focus);
  drawRings(ctx, cam, mission, time);
  drawDropZones(ctx, cam, mission, time);
  drawBombsight(ctx, cam, s, mission, time);
  drawCrates(ctx, cam, mission);
  if (view === 'chase') drawPlane(ctx, cam, s, time);
  return cam;
}

// Menu backdrop: a slow orbit around the parked plane on the runway.
export function menuCamera(time, w, h) {
  const a = time * 0.05;
  const eye = { x: Math.sin(a) * 52, y: 13 + Math.sin(time * 0.11) * 2, z: Math.cos(a) * 52 - 20 };
  const target = { x: 0, y: 3, z: 0 };
  return makeCamera(eye, target, 0, w, h, 60);
}

export function drawMenuScene(ctx, time, scenery) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const cam = menuCamera(time, w, h);
  const parked = {
    x: 0, y: 1.6, z: 0, heading: 0, pitch: 0, roll: 0,
    speed: 0, throttle: 0, gearDown: true,
  };
  const focus = { x: 0, z: 0 };
  drawSky(ctx, cam, w, h);
  drawTerrain(ctx, cam, focus);
  drawRiver(ctx, cam, focus);
  drawRunway(ctx, cam);
  drawClouds(ctx, cam, scenery.clouds, focus);
  drawTrees(ctx, cam, scenery.trees, focus);
  drawPlane(ctx, cam, parked, time);
}

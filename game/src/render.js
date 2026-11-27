// Sky Courier — the renderer: a small software 3D engine on Canvas 2D.
// One job: turn the world (terrain, runway, rings, plane, clouds) into a
// picture, from either the chase camera or the cockpit, plus the menu scene.








const SUN_DIR = normalise({ x: -0.55, y: 0.62, z: -0.35 }); // late-afternoon sun

// One soft radial blob, pre-rendered once: ground mist, waterfall spray,
// cloud wisps, exhaust puffs and sun shafts all stamp this sprite
// instead of paying for a fresh radial gradient every frame.
const softSprite = (() => {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.38)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return c;
})();

// The same soft blob in black: cloud shadows on the ground and tree
// shadows stamp this one, so no per-frame gradients there either.
const darkSprite = (() => {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(12,20,14,0.9)');
  grad.addColorStop(0.55, 'rgba(12,20,14,0.38)');
  grad.addColorStop(1, 'rgba(12,20,14,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return c;
})();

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
function makeCamera(eye, target, roll, w, h, fovDegrees) {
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

function project(cam, p) {
  const v = sub(p, cam.eye);
  const cx = dot(v, cam.r);
  const cy = dot(v, cam.u);
  const cz = dot(v, cam.f);
  if (cz < cam.near) return null;
  const s = cam.focal / cz;
  return { x: cam.w / 2 + cx * s, y: cam.h / 2 - cy * s, d: cz };
}

// Chase camera: behind and above the plane, rolling with it a little.
function chaseCamera(s, w, h, fovDegrees) {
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
function cockpitCamera(s, w, h, fovDegrees) {
  const { f, u } = frameVectors(s.heading, s.pitch, s.roll);
  const eye = {
    x: s.x + f.x * 1.4 + u.x * 1.15,
    y: s.y + f.y * 1.4 + u.y * 1.15,
    z: s.z + f.z * 1.4 + u.z * 1.15,
  };
  const target = { x: s.x + f.x * 120, y: s.y + f.y * 120, z: s.z + f.z * 120 };
  return makeCamera(eye, target, s.roll, w, h, fovDegrees);
}

function drawSky(ctx, cam, w, h, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#1d4c84');
  grad.addColorStop(0.38, PALETTE.skyMid);
  grad.addColorStop(0.72, '#c9e0f0');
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
    // Wide warm halo washing that side of the sky.
    const glowR = Math.max(w, h) * 0.42;
    const halo = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, glowR);
    halo.addColorStop(0, 'rgba(255, 220, 150, 0.55)');
    halo.addColorStop(0.25, 'rgba(255, 205, 120, 0.22)');
    halo.addColorStop(1, 'rgba(255, 205, 120, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, glowR, 0, Math.PI * 2);
    ctx.fill();
    // Tight glow ring hugging the disc.
    ctx.fillStyle = PALETTE.sunGlow;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 90, 0, Math.PI * 2);
    ctx.fill();
    // The disc itself, hot white at the core.
    const disc = ctx.createRadialGradient(sp.x, sp.y, 2, sp.x, sp.y, 36);
    disc.addColorStop(0, '#fffef8');
    disc.addColorStop(0.55, PALETTE.sun);
    disc.addColorStop(1, '#ffd98a');
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 36, 0, Math.PI * 2);
    ctx.fill();
    // Volumetric-feeling light: soft shafts fanning out from the sun
    // (stretched sprite stamps, so they cost almost nothing), plus a
    // few faint lens ghosts strung along the sun-to-centre axis.
    const maxDim = Math.max(w, h);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4 + Math.sin((time || 0) * 0.04 + i * 1.7) * 0.03;
      const len = maxDim * (0.7 + (i % 3) * 0.16);
      const wid = 70 + (i % 3) * 52;
      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.rotate(a);
      ctx.globalAlpha = 0.09;
      ctx.drawImage(softSprite, 0, -wid / 2, len, wid);
      ctx.restore();
    }
    const gx = w / 2 - sp.x;
    const gy = h / 2 - sp.y;
    const ghosts = [
      { t: 0.64, r: 16, c: 'rgba(140, 200, 255, 0.10)' },
      { t: 1.16, r: 30, c: 'rgba(255, 214, 130, 0.08)' },
      { t: 1.7, r: 11, c: 'rgba(255, 160, 120, 0.10)' },
    ];
    for (const gh of ghosts) {
      ctx.fillStyle = gh.c;
      ctx.beginPath();
      ctx.arc(sp.x + gx * gh.t, sp.y + gy * gh.t, gh.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// Distant peaks ringing the valley: a backdrop ring fixed relative to
// the camera focus (parallax-free, like a skybox), each peak a lit face,
// a shaded face and a snow cap. Drawn right after the sky so the real
// terrain overpaints their bases.
const PEAKS = (() => {
  const rng = makeRng(SEED + 777);
  const arr = [];
  for (let i = 0; i < 18; i++) {
    arr.push({
      a: (i / 18) * Math.PI * 2 + (rng() - 0.5) * 0.3,
      dist: 3400 + rng() * 800,
      h: 540 + rng() * 460,
      w: 520 + rng() * 460,
      flip: rng() > 0.5,
      far: false,
    });
  }
  // A second, taller ring far behind the first, half-lost in haze:
  // the layered silhouettes sell the depth of the range.
  for (let i = 0; i < 13; i++) {
    arr.push({
      a: (i / 13) * Math.PI * 2 + 0.24 + (rng() - 0.5) * 0.3,
      dist: 5000 + rng() * 900,
      h: 760 + rng() * 520,
      w: 700 + rng() * 520,
      flip: rng() > 0.5,
      far: true,
    });
  }
  return arr;
})();

// Screen y of the true horizon (a point far ahead at eye level).
function horizonY(cam) {
  const p = project(cam, {
    x: cam.eye.x + cam.f.x * 3000,
    y: cam.eye.y,
    z: cam.eye.z + cam.f.z * 3000,
  });
  return p ? p.y : null;
}

// One horizontal band of valley fog centred at hy + yOff.
function fogBand(ctx, hy, yOff, height, alpha) {
  const y0 = hy + yOff;
  const g = ctx.createLinearGradient(0, y0 - height, 0, y0 + height);
  g.addColorStop(0, 'rgba(233, 240, 246, 0)');
  g.addColorStop(0.5, `rgba(233, 240, 246, ${alpha})`);
  g.addColorStop(1, 'rgba(233, 240, 246, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, y0 - height, VIEW_W, height * 2);
}

function drawPeaks(ctx, cam, focus) {
  const far = [];
  const near = [];
  for (const pk of PEAKS) {
    const cx = focus.x + Math.cos(pk.a) * pk.dist;
    const cz = focus.z + Math.sin(pk.a) * pk.dist;
    const dx = cx - cam.eye.x;
    const dz = cz - cam.eye.z;
    (pk.far ? far : near).push({ pk, cx, cz, d2: dx * dx + dz * dz });
  }
  const drawSet = (items, cFlip, cLit, cShade, snowC, capT) => {
    items.sort((a, b) => b.d2 - a.d2);
    for (const { pk, cx, cz } of items) {
      const px = -Math.sin(pk.a);
      const pz = Math.cos(pk.a);
      const baseL = { x: cx - px * pk.w, y: -60, z: cz - pz * pk.w };
      const baseR = { x: cx + px * pk.w, y: -60, z: cz + pz * pk.w };
      const baseM = { x: cx, y: -60, z: cz };
      const apex = { x: cx, y: pk.h, z: cz };
      drawQuad(ctx, cam, [baseL, apex, baseM], pk.flip ? cFlip : cLit);
      drawQuad(ctx, cam, [apex, baseR, baseM], cShade);
      // Snow cap: a kite over the top of the peak.
      const capPt = (b, t) => ({
        x: apex.x + (b.x - apex.x) * t,
        y: apex.y + (b.y - apex.y) * t,
        z: apex.z + (b.z - apex.z) * t,
      });
      drawQuad(ctx, cam, [capPt(baseL, capT), apex, capPt(baseR, capT), capPt(baseM, capT + 0.12)], snowC);
    }
  };
  // Farthest silhouettes first, then a band of valley fog, then the
  // near range, then a thinner wisp of fog at its feet — layered haze.
  drawSet(far, '#c3d3e4', '#b7c9dd', '#a9bfd8', '#e9eff5', 0.3);
  const hy = horizonY(cam);
  if (hy !== null) fogBand(ctx, hy, -6, 46, 0.32);
  drawSet(near, PALETTE.peakFar, PALETTE.peakNear, PALETTE.peakShade, PALETTE.snow, 0.34);
  if (hy !== null) fogBand(ctx, hy, 26, 30, 0.15);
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
  const haze = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  haze.addColorStop(0, 'rgba(246, 207, 150, 0.26)');
  haze.addColorStop(0.3, 'rgba(246, 207, 150, 0.10)');
  haze.addColorStop(0.55, 'rgba(246, 207, 150, 0.0)');
  haze.addColorStop(1, 'rgba(246, 207, 150, 0.0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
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

// Control tower beside the runway, west of the strip toward the
// south end — pushed farther out and built at 0.62 scale so it reads
// as a small landmark at the edge of the frame instead of looming
// over the portrait screen: on the menu orbit, on final approach and
// on the take-off roll it now takes up only a modest slice of the
// picture and never blocks the runway view. A tapered shaft with
// window strips and a blue sign band on the runway side, a glass cab
// on top, an antenna mast, and red obstruction lights that blink.
// Flat quads plus two screen-space lamp dots — it costs almost
// nothing per frame.
const TOWER = { x: -46, z: -185 };
const TOWER_SCALE = 0.62;
const TOWER_Y = heightAt(TOWER.x, TOWER.z);
function drawTower(ctx, cam, time, focus) {
  const dx = TOWER.x - focus.x;
  const dz = TOWER.z - focus.z;
  if (dx * dx + dz * dz > 2600 * 2600) return;
  const bx = TOWER.x;
  const by = TOWER_Y;
  const bz = TOWER.z;
  const P = (lx, ly, lz) => ({
    x: bx + lx * TOWER_SCALE,
    y: by + ly * TOWER_SCALE,
    z: bz + lz * TOWER_SCALE,
  });
  // Apron pad and the low base building the shaft stands on.
  drawQuad(ctx, cam, [P(-11, 0.18, -9), P(11, 0.18, -9), P(11, 0.18, 9), P(-11, 0.18, 9)], '#555a60');
  drawQuad(ctx, cam, [P(-5.5, 0, 4.2), P(5.5, 0, 4.2), P(5.5, 4, 4.2), P(-5.5, 4, 4.2)], '#b9c1c7');
  drawQuad(ctx, cam, [P(5.5, 0, 4.2), P(5.5, 0, -4.2), P(5.5, 4, -4.2), P(5.5, 4, 4.2)], shade('#b9c1c7', 0.78));
  drawQuad(ctx, cam, [P(5.5, 0, -4.2), P(-5.5, 0, -4.2), P(-5.5, 4, -4.2), P(5.5, 4, -4.2)], shade('#b9c1c7', 0.92));
  drawQuad(ctx, cam, [P(-5.5, 0, -4.2), P(-5.5, 0, 4.2), P(-5.5, 4, 4.2), P(-5.5, 4, -4.2)], shade('#b9c1c7', 0.86));
  drawQuad(ctx, cam, [P(-5.9, 4, -4.6), P(5.9, 4, -4.6), P(5.9, 4, 4.6), P(-5.9, 4, 4.6)], '#7d868d');
  // A square box section: four side faces between two heights, with
  // per-face shades (south, east, north, west). hwAt interpolates the
  // half-width so tapered sections stay true.
  const box = (hwAt, yA, yB, colors) => {
    const a = hwAt(yA);
    const b = hwAt(yB);
    drawQuad(ctx, cam, [P(-a, yA, a), P(a, yA, a), P(b, yB, b), P(-b, yB, b)], colors[0]);
    drawQuad(ctx, cam, [P(a, yA, a), P(a, yA, -a), P(b, yB, -b), P(b, yB, b)], colors[1]);
    drawQuad(ctx, cam, [P(a, yA, -a), P(-a, yA, -a), P(-b, yB, -b), P(b, yB, -b)], colors[2]);
    drawQuad(ctx, cam, [P(-a, yA, -a), P(-a, yA, a), P(-b, yB, b), P(-b, yB, b)], colors[3]);
  };
  // Shaft: tapering from 5.8 m square at the base roof to 4.5 m at
  // the cab, 21 m tall.
  const shaftHw = (y) => 2.9 + (2.25 - 2.9) * ((y - 4) / 21);
  const shaftC = '#ccd3d8';
  box(shaftHw, 4, 25, [shaftC, shade(shaftC, 0.78), shade(shaftC, 0.92), shade(shaftC, 0.86)]);
  // Window strips running up the middle of each shaft face.
  const winC = '#2e4a5c';
  const strip = (face) => {
    const ya = 7;
    const yb = 22.5;
    const ha = shaftHw(ya) + 0.04;
    const hb = shaftHw(yb) + 0.04;
    const wa = 0.52;
    const wb = 0.4;
    let pts;
    if (face === 0) pts = [P(-wa, ya, ha), P(wa, ya, ha), P(wb, yb, hb), P(-wb, yb, hb)];
    else if (face === 1) pts = [P(ha, ya, wa), P(ha, ya, -wa), P(hb, yb, -wb), P(hb, yb, wb)];
    else if (face === 2) pts = [P(wa, ya, -ha), P(-wa, ya, -ha), P(-wb, yb, -hb), P(wb, yb, -hb)];
    else pts = [P(-ha, ya, -wa), P(-ha, ya, wa), P(-hb, yb, wb), P(-hb, yb, -wb)];
    drawQuad(ctx, cam, pts, winC);
  };
  strip(0);
  strip(1);
  strip(2);
  strip(3);
  // Blue sign band on the runway side of the shaft (the +X face, now
  // that the tower stands west of the strip), lettered when the
  // camera is on that side.
  const sY0 = 19.2;
  const sY1 = 21.6;
  drawQuad(
    ctx,
    cam,
    [
      P(shaftHw(sY0) + 0.05, sY0, 1.7),
      P(shaftHw(sY0) + 0.05, sY0, -1.7),
      P(shaftHw(sY1) + 0.05, sY1, -1.55),
      P(shaftHw(sY1) + 0.05, sY1, 1.55),
    ],
    '#1d5fa8',
  );
  if (cam.eye.x > bx) {
    const sp = project(cam, P(shaftHw(20.4) + 0.3, 20.4, 0));
    if (sp) {
      const fs = clamp((3.4 * cam.focal) / sp.d, 7, 46);
      ctx.save();
      ctx.font = `800 ${fs}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('塔台 TOWER', sp.x, sp.y);
      ctx.restore();
    }
  }
  // Cab: a solid collar, the glass control room all round with a
  // centre post on each face, and a roof slab on top.
  const collarC = '#aeb7bd';
  box(() => 3.0, 25, 26.3, [collarC, shade(collarC, 0.78), shade(collarC, 0.92), shade(collarC, 0.86)]);
  const glassC = '#406b82';
  box(() => 3.85, 26.3, 29.4, [glassC, shade(glassC, 0.75), shade(glassC, 0.9), shade(glassC, 0.84)]);
  const postC = '#22303c';
  drawQuad(ctx, cam, [P(-0.13, 26.3, 3.89), P(0.13, 26.3, 3.89), P(0.13, 29.4, 3.89), P(-0.13, 29.4, 3.89)], postC);
  drawQuad(ctx, cam, [P(3.89, 26.3, 0.13), P(3.89, 26.3, -0.13), P(3.89, 29.4, -0.13), P(3.89, 29.4, 0.13)], postC);
  drawQuad(ctx, cam, [P(0.13, 26.3, -3.89), P(-0.13, 26.3, -3.89), P(-0.13, 29.4, -3.89), P(0.13, 29.4, -3.89)], postC);
  drawQuad(ctx, cam, [P(-3.89, 26.3, -0.13), P(-3.89, 26.3, 0.13), P(-3.89, 29.4, 0.13), P(-3.89, 29.4, -0.13)], postC);
  const roofC = '#7d868d';
  box(() => 4.3, 29.4, 30.2, [roofC, shade(roofC, 0.78), shade(roofC, 0.92), shade(roofC, 0.86)]);
  drawQuad(ctx, cam, [P(-4.3, 30.2, -4.3), P(4.3, 30.2, -4.3), P(4.3, 30.2, 4.3), P(-4.3, 30.2, 4.3)], shade(roofC, 1.08));
  // Antenna mast on the roof with a crossbar near the top.
  drawQuad(ctx, cam, [P(-0.09, 30.2, 0), P(0.09, 30.2, 0), P(0.09, 35.8, 0), P(-0.09, 35.8, 0)], '#3a4249');
  drawQuad(ctx, cam, [P(0, 30.2, -0.09), P(0, 30.2, 0.09), P(0, 35.8, 0.09), P(0, 35.8, -0.09)], '#3a4249');
  drawQuad(ctx, cam, [P(-1.1, 34.6, 0), P(1.1, 34.6, 0), P(1.1, 34.85, 0), P(-1.1, 34.85, 0)], '#3a4249');
  // Red obstruction lights — antenna tip and mid-shaft — blinking in
  // step, the way a real tower warns traffic at dusk.
  const lit = time % 1.6 < 0.95;
  const lamp = (p, r0) => {
    const s = project(cam, p);
    if (!s) return;
    const r = clamp((r0 * cam.focal) / s.d, 1.6, 10);
    ctx.save();
    if (lit) {
      ctx.fillStyle = 'rgba(255, 45, 45, 0.32)';
      ctx.beginPath();
      ctx.arc(s.x, s.y, r * 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff2d2d';
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255, 45, 45, 0.35)';
      ctx.beginPath();
      ctx.arc(s.x, s.y, r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };
  lamp(P(0, 36.1, 0), 0.85);
  lamp(P(shaftHw(15) + 0.25, 15, 0), 0.6);
}

// Terminal building on the east side of the strip, mirroring the
// tower across the runway so neither crowds the other: a long low
// block (166 m) parallel to the runway with a glass curtain wall
// facing the apron, a blue roof sign lettered for the runway side,
// and three jet bridges reaching over the apron in front of it. It
// sits in the flattened ground east of the strip, clear of the
// runway, and shows up on the menu orbit, on final approach and
// during the take-off roll. Around ninety flat quads, distance-
// culled — negligible per frame, phones included.
const TERM = { x0: 32, x1: 46, z0: -198, z1: -32, h: 11 };
const TERM_Y = heightAt(39, -115);
function drawTerminal(ctx, cam, focus) {
  const dx = 39 - focus.x;
  const dz = -115 - focus.z;
  if (dx * dx + dz * dz > 2600 * 2600) return;
  const { x0, x1, z0, z1, h } = TERM;
  const P = (x, y, z) => ({ x, y: TERM_Y + y, z });
  const wallC = '#c9cfd4';
  const glassC = '#41748e';
  const frameC = '#22303c';
  const roofC = '#7d868d';
  // Apron: the concrete pad between the runway edge and the
  // terminal front, with a yellow taxi line and stand lead-ins.
  drawQuad(ctx, cam, [P(19.5, 0.22, z0 - 4), P(x0 + 1.5, 0.22, z0 - 4), P(x0 + 1.5, 0.22, z1 + 4), P(19.5, 0.22, z1 + 4)], '#5b6065');
  drawQuad(ctx, cam, [P(25.8, 0.28, z0 + 8), P(26.3, 0.28, z0 + 8), P(26.3, 0.28, z1 - 8), P(25.8, 0.28, z1 - 8)], '#d8a723');
  for (const zb of [-168, -115, -62]) {
    drawQuad(ctx, cam, [P(26.05, 0.28, zb - 4), P(26.55, 0.28, zb - 4), P(26.55, 0.28, zb + 4), P(26.05, 0.28, zb + 4)], '#d8a723');
  }
  // Plinth the block stands on, skirt buried so the base sits true.
  drawQuad(ctx, cam, [P(x0, -0.8, z1), P(x1, -0.8, z1), P(x1, 0.9, z1), P(x0, 0.9, z1)], shade(wallC, 0.97));
  drawQuad(ctx, cam, [P(x1, -0.8, z1), P(x1, -0.8, z0), P(x1, 0.9, z0), P(x1, 0.9, z1)], shade(wallC, 0.9));
  drawQuad(ctx, cam, [P(x1, -0.8, z0), P(x0, -0.8, z0), P(x0, 0.9, z0), P(x1, 0.9, z0)], shade(wallC, 0.84));
  drawQuad(ctx, cam, [P(x0, -0.8, z0), P(x0, -0.8, z1), P(x0, 0.9, z1), P(x0, 0.9, z0)], shade(wallC, 0.93));
  // End walls: solid with a broad glass inset.
  const endWall = (ze, f) => {
    drawQuad(ctx, cam, [P(x0, 0.9, ze), P(x1, 0.9, ze), P(x1, h, ze), P(x0, h, ze)], shade(wallC, f));
    drawQuad(ctx, cam, [P(x0 + 2.2, 2.2, ze), P(x1 - 2.2, 2.2, ze), P(x1 - 2.2, 8.4, ze), P(x0 + 2.2, 8.4, ze)], shade(glassC, f));
  };
  endWall(z0, 0.86);
  endWall(z1, 0.98);
  // Roof slab with a slight overhang all round.
  drawQuad(ctx, cam, [P(x0 - 1, h, z1 + 1.5), P(x0 - 1, h + 0.55, z1 + 1.5), P(x0 - 1, h + 0.55, z0 - 1.5), P(x0 - 1, h, z0 - 1.5)], shade(roofC, 0.86));
  drawQuad(ctx, cam, [P(x1 + 1, h, z0 - 1.5), P(x1 + 1, h + 0.55, z0 - 1.5), P(x1 + 1, h + 0.55, z1 + 1.5), P(x1 + 1, h, z1 + 1.5)], shade(roofC, 0.78));
  drawQuad(ctx, cam, [P(x0 - 1, h + 0.55, z0 - 1.5), P(x1 + 1, h + 0.55, z0 - 1.5), P(x1 + 1, h + 0.55, z1 + 1.5), P(x0 - 1, h + 0.55, z1 + 1.5)], shade(roofC, 1.08));
  // Long faces. The far one goes down first, then the jet bridges,
  // then the near one, so the painter order stays honest from
  // whichever side the camera is on.
  const eastWall = () => {
    drawQuad(ctx, cam, [P(x1, 0.9, z1), P(x1, 0.9, z0), P(x1, h, z0), P(x1, h, z1)], shade(wallC, 0.9));
    drawQuad(ctx, cam, [P(x1 + 0.05, 7.3, z0 + 10), P(x1 + 0.05, 7.3, z1 - 10), P(x1 + 0.05, 9.3, z1 - 10), P(x1 + 0.05, 9.3, z0 + 10)], shade(glassC, 0.8));
    drawQuad(ctx, cam, [P(x1 + 0.05, 0.9, -52), P(x1 + 0.05, 0.9, -47), P(x1 + 0.05, 3.4, -47), P(x1 + 0.05, 3.4, -52)], frameC);
  };
  const westGlass = () => {
    // Sill band under the glass, then twelve curtain-wall bays with
    // dark mullions between them and a rail across the middle.
    drawQuad(ctx, cam, [P(x0, 0.9, z0), P(x0, 0.9, z1), P(x0, 1.25, z1), P(x0, 1.25, z0)], shade(wallC, 0.93));
    const bays = 12;
    for (let i = 0; i < bays; i++) {
      const za = z0 + ((z1 - z0) * i) / bays;
      const zb = z0 + ((z1 - z0) * (i + 1)) / bays;
      drawQuad(ctx, cam, [P(x0, 1.25, za), P(x0, 1.25, zb), P(x0, h - 0.6, zb), P(x0, h - 0.6, za)], i % 2 ? glassC : shade(glassC, 0.93));
    }
    for (let i = 0; i <= bays; i++) {
      const zm = z0 + ((z1 - z0) * i) / bays;
      drawQuad(ctx, cam, [P(x0 - 0.06, 0.9, zm - 0.28), P(x0 - 0.06, 0.9, zm + 0.28), P(x0 - 0.06, h, zm + 0.28), P(x0 - 0.06, h, zm - 0.28)], frameC);
    }
    drawQuad(ctx, cam, [P(x0 - 0.06, 5.95, z0), P(x0 - 0.06, 5.95, z1), P(x0 - 0.06, 6.35, z1), P(x0 - 0.06, 6.35, z0)], frameC);
    drawQuad(ctx, cam, [P(x0, h - 0.6, z0), P(x0, h - 0.6, z1), P(x0, h, z1), P(x0, h, z0)], shade(wallC, 0.93));
  };
  // Jet bridges: a floored box on a support column reaching from
  // the glass front out over the apron, glass cab at the far end.
  const bridge = (zb) => {
    const xa = 22.8;
    const xb = x0 + 0.6;
    drawQuad(ctx, cam, [P(xa, 6.0, zb - 1.5), P(xb, 6.0, zb - 1.5), P(xb, 6.0, zb + 1.5), P(xa, 6.0, zb + 1.5)], '#aeb6bb');
    drawQuad(ctx, cam, [P(xa, 3.6, zb + 1.5), P(xb, 3.6, zb + 1.5), P(xb, 3.6, zb - 1.5), P(xa, 3.6, zb - 1.5)], shade('#aeb6bb', 0.72));
    drawQuad(ctx, cam, [P(xa, 3.6, zb + 1.5), P(xb, 3.6, zb + 1.5), P(xb, 6.0, zb + 1.5), P(xa, 6.0, zb + 1.5)], '#c2c9cd');
    drawQuad(ctx, cam, [P(xa + 1.2, 4.6, zb + 1.56), P(xb - 1, 4.6, zb + 1.56), P(xb - 1, 5.4, zb + 1.56), P(xa + 1.2, 5.4, zb + 1.56)], glassC);
    drawQuad(ctx, cam, [P(xb, 3.6, zb - 1.5), P(xa, 3.6, zb - 1.5), P(xa, 6.0, zb - 1.5), P(xb, 6.0, zb - 1.5)], shade('#c2c9cd', 0.84));
    drawQuad(ctx, cam, [P(xa + 1.2, 4.6, zb - 1.56), P(xb - 1, 4.6, zb - 1.56), P(xb - 1, 5.4, zb - 1.56), P(xa + 1.2, 5.4, zb - 1.56)], shade(glassC, 0.9));
    drawQuad(ctx, cam, [P(xa, 3.6, zb - 1.5), P(xa, 3.6, zb + 1.5), P(xa, 6.0, zb + 1.5), P(xa, 6.0, zb - 1.5)], '#2e4a5c');
    // Support column down to the apron.
    drawQuad(ctx, cam, [P(24.2, 0.2, zb - 0.55), P(24.2, 0.2, zb + 0.55), P(24.2, 3.6, zb + 0.55), P(24.2, 3.6, zb - 0.55)], '#8b939a');
    drawQuad(ctx, cam, [P(23.65, 0.2, zb + 0.55), P(24.75, 0.2, zb + 0.55), P(24.75, 3.6, zb + 0.55), P(23.65, 3.6, zb + 0.55)], shade('#8b939a', 0.85));
    // Rotunda where the bridge meets the building.
    drawQuad(ctx, cam, [P(x0 - 1.2, 3.2, zb - 2), P(x0 - 1.2, 3.2, zb + 2), P(x0 - 1.2, 6.5, zb + 2), P(x0 - 1.2, 6.5, zb - 2)], shade('#c2c9cd', 0.95));
    drawQuad(ctx, cam, [P(x0 - 1.2, 6.5, zb - 2), P(x0 + 0.6, 6.5, zb - 2), P(x0 + 0.6, 6.5, zb + 2), P(x0 - 1.2, 6.5, zb + 2)], '#aeb6bb');
  };
  const bridges = () => {
    bridge(-168);
    bridge(-115);
    bridge(-62);
  };
  if (cam.eye.x < (x0 + x1) / 2) {
    eastWall();
    westGlass();
    bridges();
  } else {
    westGlass();
    bridges();
    eastWall();
  }
  // Roof sign: a blue board on posts along the roof's runway edge,
  // lettered on the runway side like the tower's sign band.
  const s0 = -152;
  const s1 = -78;
  const boardF = () =>
    drawQuad(ctx, cam, [P(33.9, h + 2.0, s0), P(33.9, h + 2.0, s1), P(33.9, h + 4.6, s1), P(33.9, h + 4.6, s0)], '#1d5fa8');
  const boardB = () =>
    drawQuad(ctx, cam, [P(34.7, h + 2.0, s1), P(34.7, h + 2.0, s0), P(34.7, h + 4.6, s0), P(34.7, h + 4.6, s1)], '#17497f');
  for (const pz of [-146, -84]) {
    drawQuad(ctx, cam, [P(34.05, h + 0.5, pz - 0.3), P(34.05, h + 0.5, pz + 0.3), P(34.05, h + 2.1, pz + 0.3), P(34.05, h + 2.1, pz - 0.3)], '#3a4249');
  }
  drawQuad(ctx, cam, [P(33.9, h + 4.6, s0), P(34.7, h + 4.6, s0), P(34.7, h + 4.6, s1), P(33.9, h + 4.6, s1)], '#17497f');
  if (cam.eye.x < 33.9) {
    boardB();
    boardF();
    const sp = project(cam, P(33.6, h + 3.3, -115));
    if (sp) {
      const fs = clamp((3.1 * cam.focal) / sp.d, 8, 64);
      ctx.save();
      ctx.font = `800 ${fs}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('航站楼 TERMINAL', sp.x, sp.y);
      ctx.restore();
    }
  } else {
    boardF();
    boardB();
  }
}

function drawRiver(ctx, cam, focus, time) {
  const pts = riverStrip(focus.z - 2400, focus.z + 2400, 80);
  const mid = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + 0.18, z: a.z + (b.z - a.z) * t });
  for (let i = 0; i + 3 < pts.length; i += 2) {
    drawQuad(ctx, cam, [pts[i], pts[i + 1], pts[i + 3], pts[i + 2]], PALETTE.water);
    // A lighter current ribbon down the middle of the flow.
    drawQuad(
      ctx,
      cam,
      [
        mid(pts[i], pts[i + 1], 0.3),
        mid(pts[i], pts[i + 1], 0.7),
        mid(pts[i + 2], pts[i + 3], 0.7),
        mid(pts[i + 2], pts[i + 3], 0.3),
      ],
      'rgba(110, 175, 220, 0.35)',
    );
  }
  // Animated sun glints sliding along the current.
  for (let i = 0; i + 3 < pts.length; i += 3) {
    const a = 0.14 + 0.13 * Math.sin(time * 2.1 + i * 0.65);
    if (a <= 0.04) continue;
    drawQuad(
      ctx,
      cam,
      [
        mid(pts[i], pts[i + 1], 0.38),
        mid(pts[i], pts[i + 1], 0.62),
        mid(pts[i + 2], pts[i + 3], 0.62),
        mid(pts[i + 2], pts[i + 3], 0.38),
      ],
      `rgba(198, 231, 250, ${a.toFixed(3)})`,
    );
  }
}

// Sun glitter scattered over the lake disc, biased to the sun side.
const LAKE_GLINTS = (() => {
  const rng = makeRng(SEED + 143);
  const arr = [];
  for (let i = 0; i < 26; i++) {
    arr.push({ u: rng() * 1.6 - 1.15, v: rng() * 2 - 1, ph: rng() * 6.28 });
  }
  return arr;
})();

// The lake: a flat water disc in its basin, with a lighter glint patch
// toward the sun side and a field of twinkling sun glitter on top.
function drawLake(ctx, cam, time) {
  const ring = (scale, ox, oz) => {
    const pts = [];
    const n = 26;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const p = project(cam, {
        x: LAKE.x + ox + Math.cos(a) * LAKE.r * scale,
        y: LAKE_LEVEL + 1.1,
        z: LAKE.z + oz + Math.sin(a) * LAKE.r * scale,
      });
      if (!p) return null;
      pts.push(p);
    }
    return pts;
  };
  const fill = (pts, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fill();
  };
  const water = ring(0.55, 0, 0);
  if (!water) return;
  ctx.save();
  fill(water, PALETTE.water);
  const glint = ring(0.3, -LAKE.r * 0.16, -LAKE.r * 0.08);
  if (glint) fill(glint, 'rgba(200, 232, 250, 0.42)');
  // Twinkling glitter: small bright flecks that flare and fade.
  for (let i = 0; i < LAKE_GLINTS.length; i++) {
    const g = LAKE_GLINTS[i];
    if (g.u * g.u + g.v * g.v > 0.85) continue;
    const p = project(cam, {
      x: LAKE.x + g.u * LAKE.r * 0.52,
      y: LAKE_LEVEL + 1.3,
      z: LAKE.z + g.v * LAKE.r * 0.52,
    });
    if (!p) continue;
    const a = 0.08 + 0.2 * (0.5 + 0.5 * Math.sin((time || 0) * 2.6 + g.ph));
    if (a < 0.13) continue;
    const r = clamp((2.4 * cam.focal) / p.d, 0.8, 6);
    ctx.fillStyle = `rgba(232, 246, 255, ${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawTrees(ctx, cam, trees, focus, time) {
  const items = [];
  for (const t of trees) {
    const dx = t.x - focus.x;
    const dz = t.z - focus.z;
    const d2 = dx * dx + dz * dz;
    if (d2 > 1600 * 1600) continue;
    const base = project(cam, { x: t.x, y: t.y, z: t.z });
    if (!base) continue;
    items.push({ t, base, d2 });
  }
  items.sort((a, b) => b.d2 - a.d2);
  for (const { t, base, d2 } of items) {
    const hPx = (t.size * cam.focal) / base.d; // tree height on screen
    if (hPx < 1.2) continue;
    const halfW = hPx * 0.42;
    // Canopy sway: a slow breathing offset on the nearer trees, and a
    // soft ground shadow that trembles with it. Far trees skip both.
    const sway = hPx > 7 ? Math.sin((time || 0) * 0.9 + (t.phase || 0)) * hPx * 0.02 : 0;
    const leanPx = t.lean * hPx * 0.4 + sway;
    if (d2 < 900 * 900 && hPx > 5) {
      const shr = hPx * 0.55;
      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.drawImage(
        darkSprite,
        base.x + hPx * 0.22 + sway * 1.6 - shr,
        base.y - shr * 0.16,
        shr * 2,
        shr * 0.32,
      );
      ctx.restore();
    }
    // Trunk.
    ctx.strokeStyle = PALETTE.trunk;
    ctx.lineWidth = Math.max(1, hPx * 0.045);
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(base.x + leanPx * 0.3, base.y - hPx * 0.22);
    ctx.stroke();
    if (t.shape === 'poplar') {
      // Poplar: a tall, narrow teardrop canopy in two tones — the
      // vertical accent layer between the conifers and the broadleafs.
      const cw = hPx * 0.2;
      const midY = base.y - hPx * 0.56;
      ctx.fillStyle = shade(t.tint, 0.8);
      ctx.beginPath();
      ctx.ellipse(base.x + leanPx, midY, cw, hPx * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = shade(t.tint, 1.14);
      ctx.beginPath();
      ctx.ellipse(base.x + leanPx - cw * 0.3, midY - hPx * 0.08, cw * 0.62, hPx * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (t.broad) {
      if (hPx < 9) {
        // Far away: the simple three-blob canopy is enough.
        const cy = base.y - hPx * 0.66;
        const r = hPx * 0.34;
        ctx.fillStyle = shade(t.tint, 0.78);
        ctx.beginPath();
        ctx.arc(base.x + leanPx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = t.tint;
        ctx.beginPath();
        ctx.arc(base.x + leanPx - r * 0.45, cy - r * 0.28, r * 0.68, 0, Math.PI * 2);
        ctx.arc(base.x + leanPx + r * 0.5, cy - r * 0.2, r * 0.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = shade(t.tint, 1.18);
        ctx.beginPath();
        ctx.arc(base.x + leanPx - r * 0.18, cy - r * 0.42, r * 0.42, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Near: stacked canopy layers at staggered heights, each with
        // its own shadow and lit side, so the crown reads deep.
        const layers = t.layers || 2;
        for (let li = 0; li < layers; li++) {
          const cy = base.y - hPx * (0.5 + li * 0.21);
          const r = hPx * (0.37 - li * 0.07);
          const ox = leanPx * (0.6 + li * 0.4) + (li % 2 ? r * 0.18 : -r * 0.12);
          ctx.fillStyle = shade(t.tint, 0.76 + li * 0.15);
          ctx.beginPath();
          ctx.arc(base.x + ox, cy, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = shade(t.tint, 0.94 + li * 0.15);
          ctx.beginPath();
          ctx.arc(base.x + ox - r * 0.42, cy - r * 0.24, r * 0.66, 0, Math.PI * 2);
          ctx.arc(base.x + ox + r * 0.48, cy - r * 0.16, r * 0.58, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = shade(t.tint, 1.18 + li * 0.1);
          ctx.beginPath();
          ctx.arc(base.x + ox - r * 0.16, cy - r * 0.4, r * 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
        // Vines trailing from the lowest canopy on the closest trees.
        if (hPx > 30) {
          ctx.strokeStyle = 'rgba(38, 84, 40, 0.75)';
          ctx.lineWidth = Math.max(1, hPx * 0.02);
          for (const vx of [-0.3, 0.34]) {
            const sx = base.x + leanPx + hPx * 0.36 * vx;
            const sy = base.y - hPx * 0.52;
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.quadraticCurveTo(sx + hPx * 0.05, sy + hPx * 0.16, sx + hPx * 0.02, sy + hPx * 0.3);
            ctx.stroke();
          }
        }
      }
    } else {
      // Conifer: stacked tiers, darker at the bottom — tall trees get
      // a fourth tier so the canopy heights vary across the forest.
      const tiers = t.size > 15 && hPx > 10 ? 4 : 3;
      for (let i = 0; i < tiers; i++) {
        const y0 = base.y - hPx * (0.14 + i * (0.76 / tiers) * 0.33);
        const y1 = y0 - hPx * (tiers === 4 ? 0.38 : 0.46);
        const hw = halfW * (1 - i * (tiers === 4 ? 0.19 : 0.24));
        ctx.fillStyle = shade(t.tint, 0.72 + i * 0.22);
        ctx.beginPath();
        ctx.moveTo(base.x - hw + leanPx * (i / tiers), y0);
        ctx.lineTo(base.x + leanPx, y1);
        ctx.lineTo(base.x + hw + leanPx * (i / tiers), y0);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
}

// Bushes: small ground blobs, shadow side first, lit crown on top.
function drawBushes(ctx, cam, bushes, focus) {
  if (!bushes) return;
  const items = [];
  for (const b of bushes) {
    const dx = b.x - focus.x;
    const dz = b.z - focus.z;
    const d2 = dx * dx + dz * dz;
    if (d2 > 1200 * 1200) continue;
    const base = project(cam, { x: b.x, y: b.y, z: b.z });
    if (!base) continue;
    items.push({ b, base, d2 });
  }
  items.sort((a, b) => b.d2 - a.d2);
  for (const { b, base } of items) {
    const r = Math.max(1.1, (b.size * cam.focal) / base.d);
    ctx.fillStyle = shade(b.tint, 0.75);
    ctx.beginPath();
    ctx.arc(base.x, base.y - r * 0.45, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = b.tint;
    ctx.beginPath();
    ctx.arc(base.x - r * 0.3, base.y - r * 0.72, r * 0.7, 0, Math.PI * 2);
    ctx.fill();
    // Blossom flecks on the flowering bushes.
    if (b.bloom && r > 3) {
      ctx.fillStyle = b.bloomColor;
      for (const [ox, oy] of [[-0.4, -0.8], [0.15, -1.05], [0.5, -0.62]]) {
        ctx.beginPath();
        ctx.arc(base.x + ox * r, base.y + oy * r, Math.max(0.8, r * 0.16), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

// Flower patches: tiny bright dots at ground level, projected one by
// one so they sit on the grass from any angle. Close range only.
function drawFlowers(ctx, cam, patches, focus) {
  if (!patches) return;
  for (const p of patches) {
    const dx = p.x - focus.x;
    const dz = p.z - focus.z;
    if (dx * dx + dz * dz > 850 * 850) continue;
    for (const d of p.dots) {
      const dp = project(cam, { x: p.x + d.dx, y: p.y + 0.4, z: p.z + d.dz });
      if (!dp) continue;
      const r = clamp((0.34 * cam.focal) / dp.d, 0.7, 3.4);
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(dp.x, dp.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Ferns: a fan of short fronds at ground level, two greens deep.
function drawFerns(ctx, cam, ferns, focus) {
  if (!ferns) return;
  for (const f of ferns) {
    const dx = f.x - focus.x;
    const dz = f.z - focus.z;
    if (dx * dx + dz * dz > 700 * 700) continue;
    const base = project(cam, { x: f.x, y: f.y, z: f.z });
    if (!base) continue;
    const r = (f.size * cam.focal) / base.d;
    if (r < 2.2) continue;
    ctx.lineWidth = Math.max(1, r * 0.09);
    ctx.strokeStyle = 'rgba(46, 102, 52, 0.9)';
    ctx.beginPath();
    for (let k = -2; k <= 2; k++) {
      const a = -Math.PI / 2 + k * 0.42;
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(base.x + Math.cos(a) * r, base.y + Math.sin(a) * r * 0.8);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(96, 158, 78, 0.85)';
    ctx.beginPath();
    for (let k = -1; k <= 1; k++) {
      const a = -Math.PI / 2 + k * 0.36;
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(base.x + Math.cos(a) * r * 0.6, base.y + Math.sin(a) * r * 0.48);
    }
    ctx.stroke();
  }
}

// Five flocks of birds circling the valley on slow, wide paths — pure
// decoration, positions derived from time so they never need state.
const BIRD_FLOCKS = [
  { cx: -320, cy: 235, cz: -650, r: 300, speed: 0.021, n: 8, phase: 0.6 },
  { cx: 520, cy: 285, cz: 780, r: 380, speed: -0.016, n: 8, phase: 2.9 },
  { cx: 120, cy: 195, cz: -1550, r: 260, speed: 0.027, n: 6, phase: 4.2 },
  { cx: -680, cy: 330, cz: 320, r: 430, speed: -0.013, n: 10, phase: 1.4 },
  { cx: 240, cy: 165, cz: 1560, r: 300, speed: 0.019, n: 7, phase: 5.3 },
];
function drawBirds(ctx, cam, time, focus) {
  ctx.save();
  ctx.strokeStyle = 'rgba(28, 38, 48, 0.85)';
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const fl of BIRD_FLOCKS) {
    for (let i = 0; i < fl.n; i++) {
      const a = time * fl.speed + fl.phase + i * 0.045;
      const bx = fl.cx + Math.cos(a) * fl.r - i * 7;
      const bz = fl.cz + Math.sin(a) * fl.r + (i % 2 ? 1 : -1) * i * 5;
      const by = fl.cy + Math.sin(time * 0.7 + i * 1.3) * 6 - Math.floor(i / 2) * 2;
      const dx = bx - focus.x;
      const dz = bz - focus.z;
      if (dx * dx + dz * dz > 2100 * 2100) continue;
      const p = project(cam, { x: bx, y: by, z: bz });
      if (!p) continue;
      const half = clamp((1.5 * cam.focal) / p.d, 1.5, 13);
      const flap = Math.sin(time * 9 + i * 0.9) * half * 0.55;
      ctx.moveTo(p.x - half, p.y - flap);
      ctx.lineTo(p.x, p.y + half * 0.18);
      ctx.lineTo(p.x + half, p.y - flap);
    }
  }
  ctx.stroke();
  ctx.restore();
}

// A cascade pouring down the west wall into the lake: a ribbon hugging
// the slope, white streaks racing downhill, foam and spray at the base.
const FALLS = { top: { x: -1290, z: 300 }, bottom: { x: -672, z: 322 } };
function drawWaterfall(ctx, cam, time) {
  const N = 14;
  const pts = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const x = FALLS.top.x + (FALLS.bottom.x - FALLS.top.x) * t;
    const z = FALLS.top.z + (FALLS.bottom.z - FALLS.top.z) * t;
    pts.push({ x, y: heightAt(x, z) + 2.0, z });
  }
  const dirx = FALLS.bottom.x - FALLS.top.x;
  const dirz = FALLS.bottom.z - FALLS.top.z;
  const dl = Math.hypot(dirx, dirz) || 1;
  const px = (-dirz / dl) * 5.5;
  const pz = (dirx / dl) * 5.5;
  for (let i = 0; i < N; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    drawQuad(ctx, cam, [
      { x: a.x - px, y: a.y, z: a.z - pz },
      { x: a.x + px, y: a.y, z: a.z + pz },
      { x: b.x + px, y: b.y, z: b.z + pz },
      { x: b.x - px, y: b.y, z: b.z - pz },
    ], i % 2 ? '#cfe8f4' : '#aed6ec');
  }
  // White water streaks racing downhill.
  for (let k = 0; k < 4; k++) {
    const t0 = ((time * 0.55 + k * 0.27) % 1 + 1) % 1;
    const i0 = Math.floor(t0 * (N - 2));
    const a = pts[i0];
    const b = pts[i0 + 2];
    if (!a || !b) continue;
    drawQuad(ctx, cam, [
      { x: a.x - px * 0.5, y: a.y + 0.5, z: a.z - pz * 0.5 },
      { x: a.x + px * 0.5, y: a.y + 0.5, z: a.z + pz * 0.5 },
      { x: b.x + px * 0.5, y: b.y + 0.5, z: b.z + pz * 0.5 },
      { x: b.x - px * 0.5, y: b.y + 0.5, z: b.z - pz * 0.5 },
    ], 'rgba(255,255,255,0.55)');
  }
  // Foam and drifting spray where the water lands.
  const bp = project(cam, pts[N]);
  if (bp) {
    const scale = cam.focal / bp.d;
    ctx.save();
    ctx.fillStyle = 'rgba(240, 250, 255, 0.5)';
    ctx.beginPath();
    ctx.arc(bp.x, bp.y, Math.max(1.5, 7 * scale), 0, Math.PI * 2);
    ctx.fill();
    for (let k = 0; k < 4; k++) {
      const ph = (time * 0.14 + k * 0.25) % 1;
      const r = (10 + ph * 30) * scale;
      // Spray rises, spreads and drifts sideways on the breeze.
      const driftX = Math.sin(time * 0.35 + k * 1.9) * r * 0.6 + ph * r * 0.5;
      ctx.globalAlpha = 0.16 * (1 - ph);
      ctx.drawImage(softSprite, bp.x - r + driftX, bp.y - r * (1.1 + ph * 0.9), r * 2, r * 2);
    }
    ctx.restore();
  }
  // Mist hanging off the middle of the fall, wandering as it fades.
  const mp = project(cam, pts[8]);
  if (mp) {
    const ms = cam.focal / mp.d;
    ctx.save();
    for (let k = 0; k < 2; k++) {
      const ph = (time * 0.1 + k * 0.5) % 1;
      const r = (16 + ph * 26) * ms;
      ctx.globalAlpha = 0.1 * (1 - ph);
      ctx.drawImage(
        softSprite,
        mp.x - r + Math.sin(time * 0.3 + k * 2.1) * r * 0.45,
        mp.y - r - ph * r * 0.8,
        r * 2,
        r * 2,
      );
    }
    ctx.restore();
  }
}

// Flat precomputed quads lying on the ground: cultivated fields,
// terrace treads and bridge parts all share this one cheap path.
function drawPlots(ctx, cam, plots, focus, maxD) {
  if (!plots) return;
  for (const p of plots) {
    const dx = p.cx - focus.x;
    const dz = p.cz - focus.z;
    if (dx * dx + dz * dz > maxD * maxD) continue;
    drawQuad(ctx, cam, p.corners, p.color);
  }
}

// Village houses: two walls, a gable, two roof slopes and a door —
// a few flat quads each, distance-culled, so a hamlet costs little.
function drawHouses(ctx, cam, houses, focus) {
  if (!houses) return;
  for (const hs of houses) {
    const dx = hs.x - focus.x;
    const dz = hs.z - focus.z;
    if (dx * dx + dz * dz > 2100 * 2100) continue;
    const cs = Math.cos(hs.rot);
    const sn = Math.sin(hs.rot);
    const pt = (lx, ly, lz) => ({
      x: hs.x + lx * cs + lz * sn,
      y: hs.y + ly,
      z: hs.z - lx * sn + lz * cs,
    });
    const hw = hs.w / 2;
    const hd = hs.d / 2;
    const wh = hs.wallH;
    const rh = hs.wallH + hs.roofH;
    drawQuad(ctx, cam, [pt(-hw, 0, hd), pt(hw, 0, hd), pt(hw, wh, hd), pt(-hw, wh, hd)], hs.wall);
    drawQuad(ctx, cam, [pt(hw, 0, hd), pt(hw, 0, -hd), pt(hw, wh, -hd), pt(hw, wh, hd)], shade(hs.wall, 0.8));
    drawQuad(ctx, cam, [pt(-hw, wh, hd), pt(hw, wh, hd), pt(0, rh, hd)], shade(hs.wall, 0.92));
    drawQuad(ctx, cam, [pt(-hw - 0.7, wh, hd + 0.7), pt(hw + 0.7, wh, hd + 0.7), pt(hw + 0.7, rh, 0), pt(-hw - 0.7, rh, 0)], hs.roof);
    drawQuad(ctx, cam, [pt(hw + 0.7, wh, -hd - 0.7), pt(-hw - 0.7, wh, -hd - 0.7), pt(-hw - 0.7, rh, 0), pt(hw + 0.7, rh, 0)], shade(hs.roof, 0.78));
    drawQuad(ctx, cam, [pt(-0.9, 0, hd + 0.06), pt(0.9, 0, hd + 0.06), pt(0.9, 2.2, hd + 0.06), pt(-0.9, 2.2, hd + 0.06)], '#4a3421');
  }
}

// Sailboats drifting in slow circles on the lake, bobbing gently.
// Positions come from time alone — no state to keep.
const BOATS = [
  { r: 30, speed: 0.03, phase: 4.6, sail: '#ffffff', hull: '#5d4522' },
  { r: 55, speed: 0.021, phase: 0.5, sail: '#f5efe0', hull: '#8a6136' },
  { r: 78, speed: -0.016, phase: 2.8, sail: '#ffd93c', hull: '#a03e24' },
];
function drawBoats(ctx, cam, time, focus) {
  for (const b of BOATS) {
    const a = time * b.speed + b.phase;
    const x = LAKE.x + Math.cos(a) * b.r;
    const z = LAKE.z + Math.sin(a) * b.r;
    const dx = x - focus.x;
    const dz = z - focus.z;
    if (dx * dx + dz * dz > 2400 * 2400) continue;
    const y = LAKE_LEVEL + 1.4 + Math.sin(time * 0.8 + b.phase * 3) * 0.25;
    const hd = a + (b.speed > 0 ? Math.PI / 2 : -Math.PI / 2); // tangent heading
    const fx = Math.sin(hd);
    const fz = Math.cos(hd);
    const rx = fz;
    const rz = -fx;
    const P = (along, side, up) => ({
      x: x + fx * along + rx * side,
      y: y + up,
      z: z + fz * along + rz * side,
    });
    drawQuad(ctx, cam, [P(-3.6, -1.2, 0), P(3.6, -1.2, 0), P(3.6, 1.2, 0), P(-3.6, 1.2, 0)], b.hull);
    drawQuad(ctx, cam, [P(-3.6, 1.2, 0), P(3.6, 1.2, 0), P(2.9, 1.0, -0.9), P(-2.9, 1.0, -0.9)], shade(b.hull, 0.7));
    const m0 = project(cam, P(0.4, 0, 0));
    const m1 = project(cam, P(0.4, 0, 5.2));
    const m2 = project(cam, P(3.1, 0, 0.5));
    if (m0 && m1 && m2) {
      ctx.fillStyle = b.sail;
      ctx.beginPath();
      ctx.moveTo(m1.x, m1.y);
      ctx.lineTo(m0.x, m0.y);
      ctx.lineTo(m2.x, m2.y);
      ctx.closePath();
      ctx.fill();
    }
  }
}

// Hot-air balloons wandering the sky on slow sine paths: a striped
// envelope, a highlight, ropes and a basket. Screen-space circles.
// Placed low and near the strip / flight path, spread around the
// valley, so at least one is in frame both on the menu orbit (camera
// near the origin, looking out) and in flight (starts look down +Z).
const BALLOONS = [
  { x: -160, y: 195, z: -760, c1: '#e84a3c', c2: '#f5efe0', ph: 0.4 },
  { x: 520, y: 175, z: 120, c1: '#3c8ae8', c2: '#ffd93c', ph: 2.2 },
  { x: -320, y: 175, z: 780, c1: '#f2a03c', c2: '#e84a3c', ph: 4.1 },
];
function drawBalloons(ctx, cam, time, focus) {
  for (const b of BALLOONS) {
    // Slow drift on the wind, plus a gentle pendulum sway: the whole
    // balloon leans a little and the basket swings under the envelope.
    const x = b.x + Math.sin(time * 0.011 + b.ph) * 130;
    const z = b.z + Math.cos(time * 0.009 + b.ph) * 90;
    const y = b.y + Math.sin(time * 0.05 + b.ph * 2) * 14;
    const dx = x - focus.x;
    const dz = z - focus.z;
    if (dx * dx + dz * dz > 3400 * 3400) continue;
    const p = project(cam, { x, y, z });
    if (!p) continue;
    const r = clamp((16 * cam.focal) / p.d, 3, 120);
    const sway = Math.sin(time * 0.45 + b.ph * 1.7);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(sway * 0.05);
    // Envelope: vertical colour gores, clipped to the balloon shape
    // (round top tapering to the mouth at the bottom).
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 1.08, 0, 0, Math.PI * 2);
    ctx.save();
    ctx.clip();
    ctx.fillStyle = b.c1;
    ctx.fillRect(-r, -r * 1.1, r * 2, r * 2.2);
    ctx.fillStyle = b.c2;
    const band = r * 0.38;
    for (const off of [-1.5, -0.5, 0.5, 1.5]) {
      ctx.fillRect(off * band - band / 2 + sway * r * 0.03, -r * 1.1, band, r * 2.2);
    }
    // Sun highlight on the upper left of the envelope.
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.34, -r * 0.38, r * 0.3, r * 0.44, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(40,32,24,0.45)';
    ctx.lineWidth = Math.max(1, r * 0.03);
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 1.08, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Skirt tapering from the envelope mouth down to the ropes.
    ctx.fillStyle = b.c1;
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, r * 0.92);
    ctx.lineTo(r * 0.34, r * 0.92);
    ctx.lineTo(r * 0.16, r * 1.18);
    ctx.lineTo(-r * 0.16, r * 1.18);
    ctx.closePath();
    ctx.fill();
    // Ropes down to the basket, which swings a touch wider than the
    // envelope leans, the way a real balloon gondola lags the sway.
    const bx = sway * r * 0.14;
    const by = r * 1.52;
    const bw = r * 0.36;
    ctx.strokeStyle = 'rgba(40,32,24,0.8)';
    ctx.lineWidth = Math.max(1, r * 0.04);
    ctx.beginPath();
    ctx.moveTo(-r * 0.15, r * 1.14);
    ctx.lineTo(bx - bw / 2, by);
    ctx.moveTo(r * 0.15, r * 1.14);
    ctx.lineTo(bx + bw / 2, by);
    ctx.moveTo(0, r * 1.16);
    ctx.lineTo(bx, by);
    ctx.stroke();
    // Basket: wicker body with a darker rim.
    ctx.fillStyle = '#6e4a28';
    ctx.fillRect(bx - bw / 2, by, bw, r * 0.3);
    ctx.fillStyle = '#54371d';
    ctx.fillRect(bx - bw / 2, by, bw, r * 0.09);
    ctx.restore();
  }
}

// Cloud shadows: soft dark pools sliding slowly across the valley
// floor on the wind, wrapping around the world edges. Sprite stamps.
const CLOUD_SHADOWS = (() => {
  const rng = makeRng(SEED + 149);
  const arr = [];
  for (let i = 0; i < 12; i++) {
    arr.push({
      x: (rng() * 2 - 1) * 2200,
      z: (rng() * 2 - 1) * 2400,
      r: 130 + rng() * 150,
      sp: 5 + rng() * 5,
    });
  }
  return arr;
})();
function drawCloudShadows(ctx, cam, time, focus) {
  ctx.save();
  for (const s of CLOUD_SHADOWS) {
    const x = ((((s.x + time * s.sp) + 2600) % 5200) + 5200) % 5200 - 2600;
    const dx = x - focus.x;
    const dz = s.z - focus.z;
    if (dx * dx + dz * dz > 2500 * 2500) continue;
    const p = project(cam, { x, y: heightAt(x, s.z) + 2, z: s.z });
    if (!p) continue;
    const r = (s.r * cam.focal) / p.d;
    if (r < 8) continue;
    ctx.globalAlpha = 0.13;
    ctx.drawImage(darkSprite, p.x - r, p.y - r * 0.3, r * 2, r * 0.6);
  }
  ctx.restore();
}

// Low mist patches hugging the lake, the river and the wet meadows,
// drifting slowly sideways. Sprite stamps, so the whole set is cheap.
const MIST_PATCHES = (() => {
  const rng = makeRng(SEED + 131);
  const arr = [];
  arr.push({ x: LAKE.x, z: LAKE.z, r: 190, y: LAKE_LEVEL + 7, ph: 0 });
  arr.push({ x: LAKE.x + 90, z: LAKE.z - 70, r: 130, y: LAKE_LEVEL + 5, ph: 2.1 });
  for (const z of [-1500, -600, 300, 1200, 1900]) {
    const x = riverCentreX(z);
    arr.push({ x, z, r: 120 + rng() * 60, y: heightAt(x, z) + 5, ph: rng() * 6 });
  }
  for (let i = 0; i < 5; i++) {
    const x = (rng() * 2 - 1) * 700;
    const z = (rng() * 2 - 1) * 2000;
    arr.push({ x, z, r: 110 + rng() * 90, y: heightAt(x, z) + 6, ph: rng() * 6 });
  }
  return arr;
})();

function drawGroundMist(ctx, cam, time, focus) {
  ctx.save();
  for (const m of MIST_PATCHES) {
    const dx = m.x - focus.x;
    const dz = m.z - focus.z;
    if (dx * dx + dz * dz > 2600 * 2600) continue;
    const drift = Math.sin(time * 0.05 + m.ph) * 22;
    const p = project(cam, { x: m.x + drift, y: m.y, z: m.z });
    if (!p) continue;
    const r = (m.r * cam.focal) / p.d;
    if (r < 6) continue;
    ctx.globalAlpha = 0.13 + 0.05 * Math.sin(time * 0.11 + m.ph * 2);
    ctx.drawImage(softSprite, p.x - r, p.y - r * 0.32, r * 2, r * 0.64);
  }
  ctx.restore();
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
      if (c.wisp) {
        // Low wisps stamp the soft sprite: flatter, cheaper, mistier.
        ctx.globalAlpha = 0.55;
        ctx.drawImage(softSprite, px - r, py - r * 0.55, r * 2, r * 1.1);
        ctx.globalAlpha = 1;
        continue;
      }
      const grad = ctx.createRadialGradient(px, py, 0, px, py, r);
      grad.addColorStop(0, c.warm ? 'rgba(255,238,205,0.92)' : 'rgba(255,255,255,0.85)');
      grad.addColorStop(0.62, c.warm ? 'rgba(252,214,160,0.38)' : 'rgba(226,238,250,0.34)');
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
    // Halo behind the next ring: a soft radial bloom so the target glows.
    if (isNext) {
      const c = project(cam, { x: ring.x, y: ring.y, z: ring.z });
      const rp = project(cam, { x: ring.x + radius, y: ring.y, z: ring.z });
      if (c && rp) {
        const sr = Math.max(6, Math.abs(rp.x - c.x));
        const hg = ctx.createRadialGradient(c.x, c.y, sr * 0.35, c.x, c.y, sr * 1.8);
        hg.addColorStop(0, 'rgba(255, 205, 80, 0.45)');
        hg.addColorStop(1, 'rgba(255, 205, 80, 0)');
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(c.x, c.y, sr * 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (isNext) {
      // A soft pillar of light rising off the target ring, visible
      // across the valley, with sparkles orbiting the rim.
      const cTop = project(cam, { x: ring.x, y: ring.y + radius, z: ring.z });
      const cBeam = project(cam, { x: ring.x, y: ring.y + radius + 170, z: ring.z });
      if (cTop && cBeam) {
        ctx.strokeStyle = 'rgba(255, 210, 90, 0.13)';
        ctx.lineWidth = clamp(700 / dist, 3, 26);
        ctx.beginPath();
        ctx.moveTo(cTop.x, cTop.y);
        ctx.lineTo(cBeam.x, cBeam.y);
        ctx.stroke();
      }
      for (let k = 0; k < 10; k++) {
        const a = time * 1.6 + (k / 10) * Math.PI * 2;
        const spk = project(cam, {
          x: ring.x + Math.cos(a) * radius * 1.18,
          y: ring.y + Math.sin(a) * radius * 1.18,
          z: ring.z,
        });
        if (!spk) continue;
        const tw = 0.45 + 0.55 * Math.sin(time * 5 + k * 1.7);
        ctx.fillStyle = `rgba(255, 236, 170, ${(0.8 * tw).toFixed(3)})`;
        const srk = clamp(500 / spk.d, 1.2, 4.5);
        ctx.fillRect(spk.x - srk / 2, spk.y - srk / 2, srk, srk);
      }
      // A thinner inner ring inside the main hoop, for detail.
      const inner = [];
      let innerOk = true;
      for (let k = 0; k <= 28; k++) {
        const a = (k / 28) * Math.PI * 2;
        const p = project(cam, {
          x: ring.x + Math.cos(a) * radius * 0.8,
          y: ring.y + Math.sin(a) * radius * 0.8,
          z: ring.z,
        });
        if (!p) {
          innerOk = false;
          break;
        }
        inner.push(p);
      }
      if (innerOk) {
        ctx.strokeStyle = 'rgba(255, 220, 120, 0.5)';
        ctx.lineWidth = Math.max(1, width * 0.38);
        ctx.beginPath();
        ctx.moveTo(inner[0].x, inner[0].y);
        for (const p of inner) ctx.lineTo(p.x, p.y);
        ctx.closePath();
        ctx.stroke();
      }
    }
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const p of pts) ctx.lineTo(p.x, p.y);
    ctx.closePath();
    if (!ring.passed) {
      // Wide, faint outer bloom under the ring itself.
      ctx.strokeStyle = PALETTE.ringHalo;
      ctx.lineWidth = width * 5.2;
      ctx.stroke();
    }
    ctx.strokeStyle = ring.passed ? PALETTE.ringDone : PALETTE.ringGlow;
    ctx.lineWidth = width * 2.6;
    ctx.stroke();
    ctx.strokeStyle = ring.passed ? PALETTE.ringDone : PALETTE.ring;
    ctx.lineWidth = width;
    ctx.stroke();
    if (isNext) {
      // Bright hot core on the ring you are aiming for.
      ctx.strokeStyle = 'rgba(255, 244, 205, 0.95)';
      ctx.lineWidth = Math.max(1.2, width * 0.34);
      ctx.stroke();
    }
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
  // Navigation lights: red on the left wingtip, green on the right,
  // and a white tail strobe that blinks once a second.
  const navDot = (v, color, blink) => {
    const p = project(cam, toWorld(v));
    if (!p) return;
    const r = clamp((1.1 * cam.focal) / p.d, 2.5, 9);
    ctx.save();
    ctx.globalAlpha = blink ? (time % 1 < 0.09 ? 1 : 0.12) : 0.95;
    ctx.fillStyle = color;
    ctx.globalAlpha *= 0.35;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 2.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = blink ? (time % 1 < 0.09 ? 1 : 0.2) : 1;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  navDot([-13.0, 0.85, -2.4], '#ff4040', false);
  navDot([13.0, 0.85, -2.4], '#3dff7a', false);
  navDot([0, 5.65, -8.8], '#ffffff', true);
  // Red anti-collision beacon on the spine, pulsing on and off.
  if (time % 1.2 < 0.6) {
    const bp = project(cam, toWorld([0, 2.18, -0.6]));
    if (bp) {
      const br = clamp((1.0 * cam.focal) / bp.d, 2, 8);
      ctx.save();
      ctx.fillStyle = 'rgba(255, 42, 42, 0.35)';
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, br * 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff2a2a';
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, br * 0.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  // Landing light: a soft cone of light spilling ahead of the nose
  // while the gear is down.
  if (s.gearDown) {
    const tw = {
      x: origin.x + f.x * 55 - u.x * 9,
      y: origin.y + f.y * 55 - u.y * 9,
      z: origin.z + f.z * 55 - u.z * 9,
    };
    const tl = { x: tw.x - r.x * 7, y: tw.y - r.y * 7, z: tw.z - r.z * 7 };
    const tr = { x: tw.x + r.x * 7, y: tw.y + r.y * 7, z: tw.z + r.z * 7 };
    const ps = project(cam, toWorld([0, -0.6, 5.6]));
    const pl = project(cam, tl);
    const pr = project(cam, tr);
    if (ps && pl && pr) {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 243, 196, 0.10)';
      ctx.beginPath();
      ctx.moveTo(ps.x, ps.y);
      ctx.lineTo(pl.x, pl.y);
      ctx.lineTo(pr.x, pr.y);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}

// Flight-path marker: where the nose is actually taking the plane.
function drawFlightPathMarker(ctx, cam, s) {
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

// Speed streaks: short white lines streaming past the plane once it is
// moving fast, so the air itself sells the speed. Particles live in
// world space, drift backward along the flight direction, and respawn
// ahead of the plane. Pure decoration — nothing reads them back.
const streaks = [];
function resetStreak(p, s, f, r, u) {
  const ang = Math.random() * Math.PI * 2;
  const rad = 5 + Math.random() * 26;
  const dist = 20 + Math.random() * 70;
  const cx = Math.cos(ang) * rad;
  const cy = Math.sin(ang) * rad;
  p.x = s.x + r.x * cx + u.x * cy + f.x * dist;
  p.y = s.y + r.y * cx + u.y * cy + f.y * dist;
  p.z = s.z + r.z * cx + u.z * cy + f.z * dist;
}

function drawSpeedStreaks(ctx, cam, s) {
  const k = clamp((s.speed - 34) / 80, 0, 1);
  if (k <= 0.02) {
    streaks.length = 0;
    return;
  }
  const { f, r, u } = frameVectors(s.heading, s.pitch, s.roll);
  while (streaks.length < 72) {
    const p = { x: 0, y: 0, z: 0 };
    resetStreak(p, s, f, r, u);
    streaks.push(p);
  }
  const dt = 1 / 60;
  const len = 3 + s.speed * 0.09;
  ctx.save();
  ctx.strokeStyle = `rgba(255, 255, 255, ${(0.42 * k).toFixed(3)})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (const p of streaks) {
    p.x -= f.x * s.speed * dt;
    p.y -= f.y * s.speed * dt;
    p.z -= f.z * s.speed * dt;
    const rel = { x: p.x - s.x, y: p.y - s.y, z: p.z - s.z };
    if (dot(rel, f) < -14 || Math.hypot(rel.x, rel.y, rel.z) > 130) {
      resetStreak(p, s, f, r, u);
    }
    const a = project(cam, p);
    const b = project(cam, { x: p.x + f.x * len, y: p.y + f.y * len, z: p.z + f.z * len });
    if (!a || !b) continue;
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  ctx.stroke();
  ctx.restore();
}

// Wingtip vortices: twin white trails streaming off the wingtips at
// speed, fading as they age. History buffers of past tip positions;
// a teleport (mission restart) clears them via the distance check.
const tipTrails = { left: [], right: [] };
function drawVortices(ctx, cam, s) {
  if (s.speed < 42) {
    tipTrails.left.length = 0;
    tipTrails.right.length = 0;
    return;
  }
  const { f, r, u } = frameVectors(s.heading, s.pitch, s.roll);
  const origin = { x: s.x, y: s.y, z: s.z };
  const tip = (sx) => ({
    x: origin.x + r.x * sx * 13.0 + u.x * 0.8 + f.x * -3.3,
    y: origin.y + r.y * sx * 13.0 + u.y * 0.8 + f.y * -3.3,
    z: origin.z + r.z * sx * 13.0 + u.z * 0.8 + f.z * -3.3,
  });
  const push = (arr, p) => {
    const last = arr[arr.length - 1];
    if (last && Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z) > 40) arr.length = 0;
    arr.push(p);
    if (arr.length > 26) arr.shift();
  };
  push(tipTrails.left, tip(-1));
  push(tipTrails.right, tip(1));
  ctx.save();
  ctx.lineCap = 'round';
  for (const arr of [tipTrails.left, tipTrails.right]) {
    for (let i = 1; i < arr.length; i++) {
      const a = project(cam, arr[i - 1]);
      const b = project(cam, arr[i]);
      if (!a || !b) continue;
      const t = i / arr.length; // newest segments are the most solid
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.3 * t).toFixed(3)})`;
      ctx.lineWidth = 1 + t * 2.2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// Exhaust puffs: a soft trail of haze from the cowling stub while the
// engine works, drifting back through the slipstream and dissipating.
const exhaustPuffs = [];
function drawExhaust(ctx, cam, s) {
  if (s.throttle > 0.25 && exhaustPuffs.length < 26 && Math.random() < s.throttle * 0.85) {
    const { f, r, u } = frameVectors(s.heading, s.pitch, s.roll);
    exhaustPuffs.push({
      x: s.x + r.x * 4.5 - u.x * 0.85 - f.x * 1.0,
      y: s.y + r.y * 4.5 - u.y * 0.85 - f.y * 1.0,
      z: s.z + r.z * 4.5 - u.z * 0.85 - f.z * 1.0,
      vx: f.x * s.speed * 0.8,
      vy: f.y * s.speed * 0.8,
      vz: f.z * s.speed * 0.8,
      life: 0,
    });
  }
  if (!exhaustPuffs.length) return;
  ctx.save();
  for (let i = exhaustPuffs.length - 1; i >= 0; i--) {
    const p = exhaustPuffs[i];
    p.life += 1 / 60;
    p.x += p.vx / 60;
    p.y += p.vy / 60;
    p.z += p.vz / 60;
    p.vx *= 0.94;
    p.vy = p.vy * 0.94 + 0.008;
    p.vz *= 0.94;
    if (p.life > 0.9) {
      exhaustPuffs.splice(i, 1);
      continue;
    }
    const pr = project(cam, p);
    if (!pr) continue;
    const rad = ((0.5 + p.life * 2.4) * cam.focal) / pr.d;
    if (rad < 1) continue;
    ctx.globalAlpha = 0.13 * (1 - p.life / 0.9);
    ctx.drawImage(softSprite, pr.x - rad, pr.y - rad, rad * 2, rad * 2);
  }
  ctx.restore();
}

// Full 3D scene for one frame. `view` is 'chase' or 'cockpit'.
function drawScene(ctx, s, mission, view, time, scenery) {
  const w = VIEW_W;
  const h = VIEW_H;
  const cam =
    view === 'cockpit'
      ? cockpitCamera(s, w, h, 68)
      : chaseCamera(s, w, h, 68);
  const focus = { x: s.x, z: s.z };
  drawSky(ctx, cam, w, h, time);
  drawPeaks(ctx, cam, focus);
  drawTerrain(ctx, cam, focus);
  drawRiver(ctx, cam, focus, time);
  drawLake(ctx, cam, time);
  drawBoats(ctx, cam, time, focus);
  drawWaterfall(ctx, cam, time);
  drawRunway(ctx, cam);
  drawTower(ctx, cam, time, focus);
  drawTerminal(ctx, cam, focus);
  drawPlots(ctx, cam, scenery.fields, focus, 2100);
  drawPlots(ctx, cam, scenery.terraces, focus, 2600);
  drawPlots(ctx, cam, scenery.bridges, focus, 2300);
  drawCloudShadows(ctx, cam, time, focus);
  drawHouses(ctx, cam, scenery.houses, focus);
  drawClouds(ctx, cam, scenery.clouds, focus);
  drawBalloons(ctx, cam, time, focus);
  drawBirds(ctx, cam, time, focus);
  drawTrees(ctx, cam, scenery.trees, focus, time);
  drawBushes(ctx, cam, scenery.bushes, focus);
  drawFlowers(ctx, cam, scenery.flowers, focus);
  drawFerns(ctx, cam, scenery.ferns, focus);
  drawGroundMist(ctx, cam, time, focus);
  drawRings(ctx, cam, mission, time);
  drawDropZones(ctx, cam, mission, time);
  drawBombsight(ctx, cam, s, mission, time);
  drawCrates(ctx, cam, mission);
  if (view === 'chase') drawPlane(ctx, cam, s, time);
  if (view === 'chase') drawVortices(ctx, cam, s);
  drawExhaust(ctx, cam, s);
  drawSpeedStreaks(ctx, cam, s);
  return cam;
}

// Menu backdrop: a slow orbit around the parked plane on the runway.
function menuCamera(time, w, h) {
  const a = time * 0.05;
  const eye = { x: Math.sin(a) * 52, y: 13 + Math.sin(time * 0.11) * 2, z: Math.cos(a) * 52 - 20 };
  const target = { x: 0, y: 3, z: 0 };
  return makeCamera(eye, target, 0, w, h, 60);
}

function drawMenuScene(ctx, time, scenery) {
  const w = VIEW_W;
  const h = VIEW_H;
  const cam = menuCamera(time, w, h);
  const parked = {
    x: 0, y: 1.6, z: 0, heading: 0, pitch: 0, roll: 0,
    speed: 0, throttle: 0, gearDown: true,
  };
  const focus = { x: 0, z: 0 };
  drawSky(ctx, cam, w, h, time);
  drawPeaks(ctx, cam, focus);
  drawTerrain(ctx, cam, focus);
  drawRiver(ctx, cam, focus, time);
  drawLake(ctx, cam, time);
  drawBoats(ctx, cam, time, focus);
  drawWaterfall(ctx, cam, time);
  drawRunway(ctx, cam);
  drawTower(ctx, cam, time, focus);
  drawTerminal(ctx, cam, focus);
  drawPlots(ctx, cam, scenery.fields, focus, 2100);
  drawPlots(ctx, cam, scenery.terraces, focus, 2600);
  drawPlots(ctx, cam, scenery.bridges, focus, 2300);
  drawCloudShadows(ctx, cam, time, focus);
  drawHouses(ctx, cam, scenery.houses, focus);
  drawClouds(ctx, cam, scenery.clouds, focus);
  drawBalloons(ctx, cam, time, focus);
  drawBirds(ctx, cam, time, focus);
  drawTrees(ctx, cam, scenery.trees, focus, time);
  drawBushes(ctx, cam, scenery.bushes, focus);
  drawFlowers(ctx, cam, scenery.flowers, focus);
  drawFerns(ctx, cam, scenery.ferns, focus);
  drawGroundMist(ctx, cam, time, focus);
  drawPlane(ctx, cam, parked, time);
}

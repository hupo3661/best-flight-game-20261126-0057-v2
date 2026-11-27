// Sky Courier — the valley: heightfield, runway, river, trees, clouds.
// One job: answer "how high is the ground here?" and hand the renderer the
// scenery it needs (trees, clouds, river ribbon).




const SEED = WORLD.seed;

// Base terrain height at world (x, z), in metres, before the lake basin
// is blended in by heightAt below.
function baseHeight(x, z) {
  // Rolling valley floor.
  let h = fbm(x * 0.0016, z * 0.0016, SEED) * 55;
  h += fbm(x * 0.006, z * 0.006, SEED + 7) * 14;
  // Valley walls: mountains rise with distance from the centreline.
  const wall = smoothstep(650, 1700, Math.abs(x));
  const ridge = 240 * (0.65 + 0.35 * fbm(x * 0.0011 + 40, z * 0.0011, SEED + 21));
  h += wall * ridge;
  // Gentle rise toward the far north and south ends of the valley.
  h += smoothstep(1800, 3200, Math.abs(z)) * 120;
  // Flatten the strip around the runway so it sits on level ground.
  const nearRunway =
    smoothstep(90, 45, Math.abs(x)) * smoothstep(520, 430, Math.abs(z));
  h = h * (1 - nearRunway) + WORLD.runwayElevation * nearRunway;
  // The river carves a shallow channel along its curve.
  const riverX = riverCentreX(z);
  const riverDip = smoothstep(46, 8, Math.abs(x - riverX)) * 6;
  return h - riverDip;
}

// A still lake on the west side of the valley floor: the terrain blends
// down to one flat level inside its basin so a water disc can sit on it.
const LAKE = { x: -540, z: 330, r: 175 };
const LAKE_LEVEL = baseHeight(LAKE.x, LAKE.z) - 1.5;

// Height of the terrain at world (x, z), in metres.
function heightAt(x, z) {
  let h = baseHeight(x, z);
  const d = Math.hypot(x - LAKE.x, z - LAKE.z);
  if (d < LAKE.r) {
    const t = smoothstep(LAKE.r, LAKE.r * 0.45, d);
    h = h * (1 - t) + LAKE_LEVEL * t;
  }
  return h;
}

// The river meanders down the east side of the valley floor.
function riverCentreX(z) {
  return 210 + 90 * Math.sin(z * 0.0011) + 30 * Math.sin(z * 0.0031 + 1.7);
}

function isOnRunway(x, z) {
  return (
    Math.abs(x) <= WORLD.runwayHalfWidth &&
    Math.abs(z) <= WORLD.runwayHalfLength
  );
}

// Colour of a terrain quad from its height and slope, in the valley palette.
function terrainColor(x, z, h, slope) {
  if (h > 210) return PALETTE.snow;
  if (slope > 0.55) return h > 130 ? PALETTE.rockDark : PALETTE.rock;
  if (h < 4 && Math.abs(x - riverCentreX(z)) < 55) return PALETTE.sand;
  // Sandy shore ringing the lake.
  if (h < LAKE_LEVEL + 2.5 && Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r) return PALETTE.sand;
  const t = clamp(h / 150, 0, 1);
  // Blend low grass into high grass with height.
  const lo = [0x4f, 0x84, 0x39];
  const hi = [0x8c, 0xbb, 0x60];
  let r = lo[0] + (hi[0] - lo[0]) * t;
  let g = lo[1] + (hi[1] - lo[1]) * t;
  let b = lo[2] + (hi[2] - lo[2]) * t;
  // Large meadow patches — sun-dried gold in places, deep green in
  // others — so the valley floor reads as textured ground, not paint.
  const patch = fbm(x * 0.004, z * 0.004, SEED + 31);
  if (patch > 0.16) {
    const k = Math.min(1, (patch - 0.16) * 2.2) * 0.45;
    r += (0xa8 - r) * k;
    g += (0xa3 - g) * k;
    b += (0x55 - b) * k;
  } else if (patch < -0.2) {
    const k = Math.min(1, (-patch - 0.2) * 2.2) * 0.5;
    r += (0x3a - r) * k;
    g += (0x66 - g) * k;
    b += (0x2e - b) * k;
  }
  // Fine grain, so nearby ground has speckle instead of flat fill.
  const grain = 1 + fbm(x * 0.03, z * 0.03, SEED + 47) * 0.13;
  return `rgb(${Math.round(clamp(r * grain, 0, 255))},${Math.round(clamp(g * grain, 0, 255))},${Math.round(clamp(b * grain, 0, 255))})`;
}

// Trees scattered on the valley floor and lower slopes: tall conifers
// and round broadleaf crowns, in a spread of greens and sizes, so the
// jungle reads dense and varied instead of one stamped triangle.
const TREE_TINTS = ['#2e5c31', '#38682f', '#427a36', '#27512c', '#4d843c', '#67913f'];
function buildTrees(count = 620) {
  const rng = makeRng(SEED + 55);
  const trees = [];
  let guard = 0;
  while (trees.length < count && guard++ < count * 40) {
    const x = (rng() * 2 - 1) * 1550;
    const z = (rng() * 2 - 1) * 2450;
    if (isOnRunway(x, z)) continue;
    if (Math.abs(x - riverCentreX(z)) < 24) continue;
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r * 0.85) continue;
    const h = heightAt(x, z);
    if (h < 4 || h > 150) continue;
    const kind = rng();
    const shape = kind < 0.48 ? 'conifer' : kind < 0.84 ? 'broad' : 'poplar';
    let s = shape === 'broad' ? 6 + rng() * 7 : shape === 'poplar' ? 9 + rng() * 6 : 8 + rng() * 11; // tree height in metres
    // A few emergent giants tower over the rest of the canopy.
    if (rng() < 0.07) s *= 1.5;
    trees.push({
      x, y: h, z,
      size: s,
      lean: (rng() - 0.5) * 0.3,
      broad: shape === 'broad',
      shape,
      layers: 2 + Math.floor(rng() * 2), // stacked canopy tiers on broadleafs
      phase: rng() * 6.283, // sway phase for the canopy / shadow animation
      tint: TREE_TINTS[Math.floor(rng() * TREE_TINTS.length)],
    });
  }
  return trees;
}

// Low bushes tucked between the trees: small two-tone blobs of green.
const BUSH_TINTS = ['#3c7031', '#2f6134', '#527d33', '#6b8f3a', '#356b2c'];
function buildBushes(count = 300) {
  const rng = makeRng(SEED + 63);
  const bushes = [];
  let guard = 0;
  while (bushes.length < count && guard++ < count * 40) {
    const x = (rng() * 2 - 1) * 1500;
    const z = (rng() * 2 - 1) * 2400;
    if (isOnRunway(x, z)) continue;
    if (Math.abs(x - riverCentreX(z)) < 22) continue;
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r * 0.9) continue;
    const h = heightAt(x, z);
    if (h < 4 || h > 150) continue;
    bushes.push({
      x, y: h, z,
      size: 1.6 + rng() * 2.4,
      tint: BUSH_TINTS[Math.floor(rng() * BUSH_TINTS.length)],
      bloom: rng() < 0.25, // some bushes carry bright blossom
      bloomColor: FLOWER_COLORS[Math.floor(rng() * FLOWER_COLORS.length)],
    });
  }
  return bushes;
}

// Flower meadows: patches of bright dots sprinkled through the grass,
// so low passes skim over colour instead of flat green.
const FLOWER_COLORS = ['#ff5d8f', '#ffd93c', '#ffffff', '#ff8c42', '#ff6b5e', '#7ec8ff'];
function buildFlowers(count = 170) {
  const rng = makeRng(SEED + 71);
  const patches = [];
  let guard = 0;
  while (patches.length < count && guard++ < count * 40) {
    const x = (rng() * 2 - 1) * 1400;
    const z = (rng() * 2 - 1) * 2300;
    if (isOnRunway(x, z)) continue;
    if (Math.abs(x - riverCentreX(z)) < 26) continue;
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r * 0.92) continue;
    const h = heightAt(x, z);
    if (h < 4 || h > 120) continue;
    const dots = [];
    const n = 5 + Math.floor(rng() * 4);
    for (let i = 0; i < n; i++) {
      dots.push({
        dx: (rng() - 0.5) * 7,
        dz: (rng() - 0.5) * 7,
        color: FLOWER_COLORS[Math.floor(rng() * FLOWER_COLORS.length)],
      });
    }
    patches.push({ x, y: h, z, dots });
  }
  return patches;
}

// Ferns: low fronds fanning out at the feet of the trees.
function buildFerns(count = 210) {
  const rng = makeRng(SEED + 79);
  const ferns = [];
  let guard = 0;
  while (ferns.length < count && guard++ < count * 40) {
    const x = (rng() * 2 - 1) * 1450;
    const z = (rng() * 2 - 1) * 2350;
    if (isOnRunway(x, z)) continue;
    if (Math.abs(x - riverCentreX(z)) < 24) continue;
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r * 0.9) continue;
    const h = heightAt(x, z);
    if (h < 4 || h > 140) continue;
    ferns.push({ x, y: h, z, size: 0.9 + rng() * 1.1 });
  }
  return ferns;
}

// Puffy clouds in three layers: low wisps drifting through the valley,
// a mid layer, and the high layer above the peaks. Some clouds catch
// the late sun and run warm; others stay cool white, so the sky varies.
function buildClouds(count = 54) {
  const rng = makeRng(SEED + 91);
  const clouds = [];
  for (let i = 0; i < count; i++) {
    const band = i % 3; // 0 low wisps, 1 mid, 2 high drifters
    const low = band === 0;
    const puffs = [];
    const n = 3 + Math.floor(rng() * 3);
    for (let j = 0; j < n; j++) {
      puffs.push({
        dx: (rng() - 0.5) * (low ? 150 : 90),
        dy: (rng() - 0.5) * 14,
        dz: (rng() - 0.5) * 30,
        r: low ? 13 + rng() * 20 : 22 + rng() * 30,
      });
    }
    clouds.push({
      x: (rng() * 2 - 1) * 2600,
      y: low ? 250 + rng() * 110 : band === 1 ? 400 + rng() * 130 : 560 + rng() * 240,
      z: (rng() * 2 - 1) * 2600,
      puffs,
      wisp: low,
      warm: rng() < 0.45, // sun-kissed clouds tint warm in the renderer
    });
  }
  return clouds;
}

// Village houses: clusters at the three hamlets the supply mission
// serves, plus a small settlement south of the strip. Placement is
// resolved here; the renderer just projects a handful of quads each.
const HOUSE_WALLS = ['#f2e6cf', '#ead9b4', '#f5efe0', '#e3cda1'];
const HOUSE_ROOFS = ['#b6502e', '#a03e24', '#c96f3a', '#96502c'];
function buildHouses() {
  const rng = makeRng(SEED + 101);
  const houses = [];
  const clusters = [
    { x: -260, z: -700, n: 6 }, // Pine Hamlet
    { x: 300, z: 150, n: 6 }, // River Hamlet
    { x: -180, z: 950, n: 5 }, // North Hamlet
    { x: 95, z: 560, n: 4 }, // settlement past the south threshold
  ];
  for (const c of clusters) {
    for (let i = 0; i < c.n; i++) {
      const x = c.x + (rng() - 0.5) * 95;
      const z = c.z + (rng() - 0.5) * 95;
      if (isOnRunway(x, z)) continue;
      if (Math.abs(x - riverCentreX(z)) < 42) continue;
      if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r * 0.9) continue;
      const y = heightAt(x, z);
      if (y < 3 || y > 120) continue;
      houses.push({
        x, y, z,
        w: 8 + rng() * 4,
        d: 7 + rng() * 3,
        wallH: 3.4 + rng() * 1.4,
        roofH: 2.4 + rng() * 1.4,
        rot: rng() * Math.PI,
        wall: HOUSE_WALLS[Math.floor(rng() * HOUSE_WALLS.length)],
        roof: HOUSE_ROOFS[Math.floor(rng() * HOUSE_ROOFS.length)],
      });
    }
  }
  return houses;
}

// Terraced fields stepped into both valley walls: strips that run
// along the slope, each tread level across its width, coloured like
// rice paddies, wheat and bare earth in rotation. Corners precomputed.
const TERRACE_COLORS = ['#79a94f', '#8fbf6a', '#7fb6c9', '#c2a15a', '#6f9e4a', '#a8a355'];
function buildTerraces() {
  const rng = makeRng(SEED + 113);
  const out = [];
  const add = (x0, x1, z0, z1, dir) => {
    const rows = 8;
    const segs = 11;
    for (let i = 0; i < rows; i++) {
      const xa = x0 + ((x1 - x0) * i) / rows;
      const xb = x0 + ((x1 - x0) * (i + 1)) / rows;
      for (let j = 0; j < segs; j++) {
        const za = z0 + ((z1 - z0) * j) / segs;
        const zb = z0 + ((z1 - z0) * (j + 1)) / segs;
        // A tread is level: take the height at its inner (valley) edge.
        const y = heightAt(dir > 0 ? xa : xb, (za + zb) / 2) + 0.5;
        out.push({
          cx: (xa + xb) / 2,
          cz: (za + zb) / 2,
          corners: [
            { x: xa, y, z: za },
            { x: xb, y, z: za },
            { x: xb, y, z: zb },
            { x: xa, y, z: zb },
          ],
          color: TERRACE_COLORS[Math.floor(rng() * TERRACE_COLORS.length)],
        });
      }
    }
  };
  add(545, 745, -470, 470, 1); // east wall
  add(-745, -545, 620, 1180, -1); // west wall, north of the lake
  return out;
}

// Cultivated plots on the valley floor west of the strip: flat colour
// rectangles — wheat, young crops, ploughed earth — so low passes skim
// over a patchwork instead of uniform grass.
const FIELD_COLORS = ['#c9a44e', '#7fae5c', '#8a6b42', '#a8a355', '#d9b45c', '#67913f'];
function buildFields() {
  const rng = makeRng(SEED + 127);
  const out = [];
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      const x = -440 + i * 82;
      const z = -230 + j * 82;
      if (heightAt(x, z) > 70) continue;
      const c = (xx, zz) => ({ x: xx, y: heightAt(xx, zz) + 0.4, z: zz });
      out.push({
        cx: x,
        cz: z,
        corners: [c(x - 34, z - 34), c(x + 34, z - 34), c(x + 34, z + 34), c(x - 34, z + 34)],
        color: FIELD_COLORS[Math.floor(rng() * FIELD_COLORS.length)],
      });
    }
  }
  return out;
}

// Wooden bridges where the valley path crosses the river: an arched
// deck on posts with a rail along each side. Geometry precomputed
// into flat quads, like the terraces and fields.
function buildBridges() {
  const out = [];
  const wood = '#8a6136';
  const dark = '#6e4a28';
  for (const zc of [-350, 900]) {
    const cx = riverCentreX(zc);
    const deckY = Math.max(heightAt(cx - 40, zc), heightAt(cx + 40, zc)) + 2.2;
    const midY = deckY + 1.6;
    const quad = (corners, color, ccx) => out.push({ cx: ccx, cz: zc, corners, color });
    // Deck: three spans, arched over the middle.
    const deckSeg = (xa, ya, xb, yb) =>
      quad(
        [
          { x: xa, y: ya, z: zc - 3.4 },
          { x: xb, y: yb, z: zc - 3.4 },
          { x: xb, y: yb, z: zc + 3.4 },
          { x: xa, y: ya, z: zc + 3.4 },
        ],
        wood,
        (xa + xb) / 2,
      );
    deckSeg(cx - 40, deckY, cx - 13, midY);
    deckSeg(cx - 13, midY, cx + 13, midY);
    deckSeg(cx + 13, midY, cx + 40, deckY);
    // Rails standing on both edges.
    for (const s of [-1, 1]) {
      const zz = zc + s * 3.3;
      const rail = (xa, ya, xb, yb) =>
        quad(
          [
            { x: xa, y: ya + 0.85, z: zz },
            { x: xb, y: yb + 0.85, z: zz },
            { x: xb, y: yb + 1.5, z: zz },
            { x: xa, y: ya + 1.5, z: zz },
          ],
          dark,
          (xa + xb) / 2,
        );
      rail(cx - 40, deckY, cx - 13, midY);
      rail(cx - 13, midY, cx + 13, midY);
      rail(cx + 13, midY, cx + 40, deckY);
    }
    // Posts down into the banks.
    for (const px of [cx - 30, cx - 10, cx + 10, cx + 30]) {
      const gy = heightAt(px, zc) - 1;
      const dy = px < cx - 13 || px > cx + 13 ? deckY : midY;
      quad(
        [
          { x: px - 0.7, y: gy, z: zc - 3 },
          { x: px + 0.7, y: gy, z: zc - 3 },
          { x: px + 0.7, y: dy, z: zc - 3 },
          { x: px - 0.7, y: dy, z: zc - 3 },
        ],
        dark,
        px,
      );
    }
  }
  return out;
}

// A flat ribbon following the river, drawn just above the waterline.
function riverStrip(z0, z1, step = 60) {
  const pts = [];
  for (let z = z0; z <= z1; z += step) {
    const cx = riverCentreX(z);
    pts.push({ x: cx - 26, y: 2.2, z });
    pts.push({ x: cx + 26, y: 2.2, z });
  }
  return pts;
}

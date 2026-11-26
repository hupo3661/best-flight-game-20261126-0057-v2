// Sky Courier — the valley: heightfield, runway, river, trees, clouds.
// One job: answer "how high is the ground here?" and hand the renderer the
// scenery it needs (trees, clouds, river ribbon).

import { WORLD, PALETTE } from './config.js';
import { fbm, makeRng, clamp, smoothstep } from './random.js';

const SEED = WORLD.seed;

// Height of the terrain at world (x, z), in metres.
export function heightAt(x, z) {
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

// The river meanders down the east side of the valley floor.
export function riverCentreX(z) {
  return 210 + 90 * Math.sin(z * 0.0011) + 30 * Math.sin(z * 0.0031 + 1.7);
}

export function isOnRunway(x, z) {
  return (
    Math.abs(x) <= WORLD.runwayHalfWidth &&
    Math.abs(z) <= WORLD.runwayHalfLength
  );
}

// Colour of a terrain quad from its height and slope, in the valley palette.
export function terrainColor(x, z, h, slope) {
  if (h > 210) return PALETTE.snow;
  if (slope > 0.55) return h > 130 ? PALETTE.rockDark : PALETTE.rock;
  if (h < 4 && Math.abs(x - riverCentreX(z)) < 55) return PALETTE.sand;
  const t = clamp(h / 150, 0, 1);
  // Blend low grass into high grass with height.
  const lo = [0x5d, 0x8a, 0x46];
  const hi = [0x7f, 0xae, 0x5c];
  const r = Math.round(lo[0] + (hi[0] - lo[0]) * t);
  const g = Math.round(lo[1] + (hi[1] - lo[1]) * t);
  const b = Math.round(lo[2] + (hi[2] - lo[2]) * t);
  return `rgb(${r},${g},${b})`;
}

// Conifer trees scattered on the valley floor and lower slopes.
export function buildTrees(count = 260) {
  const rng = makeRng(SEED + 55);
  const trees = [];
  let guard = 0;
  while (trees.length < count && guard++ < count * 40) {
    const x = (rng() * 2 - 1) * 1500;
    const z = (rng() * 2 - 1) * 2400;
    if (isOnRunway(x, z)) continue;
    if (Math.abs(x - riverCentreX(z)) < 24) continue;
    const h = heightAt(x, z);
    if (h < 4 || h > 150) continue;
    const s = 7 + rng() * 9; // tree height in metres
    trees.push({ x, y: h, z, size: s, lean: (rng() - 0.5) * 0.3 });
  }
  return trees;
}

// Puffy clouds drifting high above the valley.
export function buildClouds(count = 22) {
  const rng = makeRng(SEED + 91);
  const clouds = [];
  for (let i = 0; i < count; i++) {
    const puffs = [];
    const n = 3 + Math.floor(rng() * 3);
    for (let j = 0; j < n; j++) {
      puffs.push({
        dx: (rng() - 0.5) * 90,
        dy: (rng() - 0.5) * 14,
        dz: (rng() - 0.5) * 30,
        r: 22 + rng() * 30,
      });
    }
    clouds.push({
      x: (rng() * 2 - 1) * 2600,
      y: 430 + rng() * 260,
      z: (rng() * 2 - 1) * 2600,
      puffs,
    });
  }
  return clouds;
}

// A flat ribbon following the river, drawn just above the waterline.
export function riverStrip(z0, z1, step = 60) {
  const pts = [];
  for (let z = z0; z <= z1; z += step) {
    const cx = riverCentreX(z);
    pts.push({ x: cx - 26, y: 2.2, z });
    pts.push({ x: cx + 26, y: 2.2, z });
  }
  return pts;
}

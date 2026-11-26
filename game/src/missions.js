// Sky Courier — missions: objectives, scoring and win/lose.
// One job: given the plane state, decide what the pilot still has to do
// and how many points it is worth. The three missions share the world
// and the plane; each one scores a different kind of flying.

import { RING_COURSE, RING_RADIUS, DROP_ZONES, DROP_RADIUS } from './config.js';
import { altitudeAgl, forwardVector } from './physics.js';
import { heightAt } from './terrain.js';
import { clamp } from './random.js';

export function freshMission(missionId) {
  if (missionId === 'rings') {
    return {
      id: 'rings',
      rings: RING_COURSE.map((r) => ({ ...r, passed: false })),
      nextRing: 0,
      score: 0,
      done: false,
      result: '',
      dropCrates: [],
    };
  }
  if (missionId === 'supply') {
    return {
      id: 'supply',
      zones: DROP_ZONES.map((z) => ({
        ...z,
        y: heightAt(z.x, z.z),
        done: false,
        missed: false,
      })),
      crates: [],
      dropsLeft: 3,
      score: 0,
      done: false,
      result: '',
      rings: [],
      nextRing: 0,
    };
  }
  return {
    id: 'landing',
    score: 0,
    done: false,
    result: '',
    rings: [],
    nextRing: 0,
    crates: [],
    landingScored: false,
  };
}

function ringCenter(ring) {
  return { x: ring.x, y: ring.y, z: ring.z };
}

// Did the plane cross the ring's plane, inside its radius, this step?
function crossedRing(prev, now, ring) {
  const c = ringCenter(ring);
  const dPrev = prev.z - c.z;
  const dNow = now.z - c.z;
  if (dPrev === 0 || dPrev * dNow > 0) return false; // no crossing of the ring plane
  const t = dPrev / (dPrev - dNow);
  const ix = prev.x + (now.x - prev.x) * t;
  const iy = prev.y + (now.y - prev.y) * t;
  const dx = ix - c.x;
  const dy = iy - c.y;
  return Math.hypot(dx, dy) < RING_RADIUS * 0.95;
}

// Objective line shown at the top of the HUD.
export function objectiveText(m, s) {
  if (m.id === 'rings') {
    if (m.done) return m.result;
    return `Ring ${m.nextRing + 1} of ${m.rings.length} — fly through the gold ring`;
  }
  if (m.id === 'supply') {
    const left = m.zones.filter((z) => !z.done).length;
    if (left === 0) return 'All crates delivered — land on the runway to finish';
    return `${left} drop zone${left > 1 ? 's' : ''} left — fly low and slow, press SPACE over the smoke`;
  }
  if (m.done) return m.result;
  return 'Land on the runway — gear down, under 55 m/s, gentle descent';
}

// Step the mission. `prev` is the plane state before this physics step.
export function stepMission(m, s, prev, events, dt = 1 / 60) {
  if (m.done) return;
  if (m.id === 'rings') {
    const ring = m.rings[m.nextRing];
    if (ring && crossedRing(prev, s, ring)) {
      ring.passed = true;
      m.nextRing += 1;
      m.score += 100;
      events.push({ type: 'ring', index: m.nextRing });
      s.message = `Ring ${m.nextRing} of ${m.rings.length}! +100`;
      s.messageUntil = s.time + 2.5;
      if (m.nextRing >= m.rings.length) {
        const timeBonus = Math.max(0, Math.round(240 - s.time) * 5);
        const fuelBonus = Math.round(s.fuel) * 2;
        m.score += timeBonus + fuelBonus;
        m.done = true;
        m.result =
          `Course complete in ${s.time.toFixed(1)}s — ` +
          `time bonus ${timeBonus}, fuel bonus ${fuelBonus}. Score ${m.score}.`;
        events.push({ type: 'mission-complete', score: m.score });
      }
    }
    if (s.fuel <= 0 && !m.done) {
      s.message = 'Out of fuel — glide it down somewhere flat';
      s.messageUntil = s.time + 3;
    }
    return;
  }

  if (m.id === 'supply') {
    // Falling crates: they keep the plane's forward speed, drag slows them,
    // the parachute opens low, then score on landing accuracy.
    for (const crate of m.crates) {
      if (crate.landed) continue;
      stepCrate(crate, dt);
      const ground = heightAt(crate.x, crate.z);
      if (crate.y <= ground + 0.5) {
        crate.y = ground + 0.5;
        crate.landed = true;
        const zone = m.zones[crate.zone];
        const d = Math.hypot(crate.x - zone.x, crate.z - zone.z);
        if (d <= DROP_RADIUS) {
          zone.done = true;
          m.score += 150;
          events.push({ type: 'drop-hit', zone: zone.name });
          s.message = `${zone.name}: crate on target! +150`;
          s.messageUntil = s.time + 2.5;
        } else {
          events.push({ type: 'drop-miss', zone: zone.name });
          s.message = `${zone.name}: crate missed by ${Math.round(d)} m`;
          s.messageUntil = s.time + 2.5;
        }
      }
    }
    return;
  }

  // Landing mission: scoring happens at touchdown, in onLanded().
}

// One crate step: forward drift with drag, falling with a parachute below 70 m.
function stepCrate(crate, dt) {
  crate.x += crate.vx * dt;
  crate.z += crate.vz * dt;
  crate.vx *= Math.max(0, 1 - 0.5 * dt);
  crate.vz *= Math.max(0, 1 - 0.5 * dt);
  crate.vy = Math.min(crate.vy + 9.8 * dt, crate.chute ? 6 : 22);
  crate.y -= crate.vy * dt;
  if (!crate.chute && crate.y - heightAt(crate.x, crate.z) < 70) crate.chute = true;
}

// Where a crate released right now would land, so the HUD can show a
// bombsight marker. Same physics as the real fall, stepped coarsely.
export function predictCrateLanding(s) {
  const f = forwardVector(s.heading, s.pitch);
  const crate = {
    x: s.x,
    y: s.y - 1,
    z: s.z,
    vx: f.x * s.speed * 0.85,
    vy: 0,
    vz: f.z * s.speed * 0.85,
    chute: false,
  };
  for (let i = 0; i < 600; i++) {
    stepCrate(crate, 1 / 30);
    if (crate.y <= heightAt(crate.x, crate.z) + 0.5) {
      return { x: crate.x, z: crate.z };
    }
  }
  return { x: crate.x, z: crate.z };
}

export function dropCrate(m, s) {
  if (m.id !== 'supply' || m.dropsLeft <= 0) return false;
  const agl = altitudeAgl(s);
  const zone = nearestZone(m, s);
  if (!zone) {
    s.message = 'No drop zone below — fly over the smoke column';
    s.messageUntil = s.time + 2;
    return false;
  }
  if (agl > 130) {
    s.message = 'Too high to drop — get below 130 m';
    s.messageUntil = s.time + 2;
    return false;
  }
  if (s.speed > 95) {
    s.message = 'Too fast to drop — slow below 95 m/s';
    s.messageUntil = s.time + 2;
    return false;
  }
  const zi = m.zones.indexOf(zone);
  const f = forwardVector(s.heading, s.pitch);
  m.crates.push({
    x: s.x,
    y: s.y - 1,
    z: s.z,
    vx: f.x * s.speed * 0.85,
    vy: 0,
    vz: f.z * s.speed * 0.85,
    chute: false,
    landed: false,
    zone: zi,
  });
  m.dropsLeft -= 1;
  s.message = `Crate away over ${zone.name}!`;
  s.messageUntil = s.time + 2;
  return true;
}

function nearestZone(m, s) {
  let best = null;
  let bestD = 1e9;
  for (const z of m.zones) {
    if (z.done) continue;
    const d = Math.hypot(s.x - z.x, s.z - z.z);
    if (d < bestD) {
      bestD = d;
      best = z;
    }
  }
  return best && bestD < 120 ? best : null;
}

// Score a landing: centreline, softness and speed. Called once at touchdown.
export function scoreLanding(m, s) {
  if (m.id === 'landing' && m.landingScored) return 0;
  m.landingScored = true;
  const centre = clamp(1 - Math.abs(s.x) / 18, 0, 1);
  const soft = clamp(1 - Math.abs(s.verticalSpeed) / 6.5, 0, 1);
  const speedOk = clamp(1 - Math.max(0, s.speed - 40) / 25, 0, 1);
  const points = Math.round(120 * centre + 110 * soft + 70 * speedOk);
  m.score += points;
  const verdict =
    points >= 260 ? 'A greaser! Textbook landing.' :
    points >= 180 ? 'A solid landing — the courier lives.' :
    points >= 100 ? 'Down in one piece, barely.' :
    'You walked away. The plane disagrees.';
  if (m.id === 'landing') {
    m.done = true;
    m.result =
      `${verdict} Centreline ${Math.round(centre * 100)}%, ` +
      `softness ${Math.round(soft * 100)}%, speed ${Math.round(speedOk * 100)}%. ` +
      `Score ${m.score}.`;
  } else {
    m.done = true;
    m.result = `${verdict} Score ${m.score}.`;
  }
  return points;
}

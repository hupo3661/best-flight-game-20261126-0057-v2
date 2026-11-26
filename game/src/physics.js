// Sky Courier — the flight model.
// One job: step the plane's state (position, attitude, speed, fuel, damage)
// from the pilot's inputs. Arcade-tuned, but with real trade-offs: speed
// buys control authority, pitch costs speed, and slow flight stalls.

import { PLANE, WORLD } from './config.js';
import { heightAt, isOnRunway } from './terrain.js';
import { clamp } from './random.js';

// Fresh state for a mission start pose.
export function freshState(start) {
  return {
    x: start.x,
    y: start.y,
    z: start.z,
    heading: start.heading,
    pitch: start.pitch,
    roll: start.roll,
    speed: start.speed,
    throttle: start.throttle,
    fuel: 100,
    damage: 0,
    gearDown: false,
    verticalSpeed: 0,
    lastContact: -99,
    time: 0,
    crashed: false,
    landed: false,
    crashReason: '',
    message: '',
    messageUntil: 0,
  };
}

// Unit forward vector from heading/pitch. Heading 0 = +Z (north), pitch > 0 = up.
export function forwardVector(heading, pitch) {
  const cp = Math.cos(pitch);
  return {
    x: Math.sin(heading) * cp,
    y: Math.sin(pitch),
    z: Math.cos(heading) * cp,
  };
}

// Right and up vectors of the airframe, with roll applied.
export function frameVectors(heading, pitch, roll) {
  const f = forwardVector(heading, pitch);
  // Right = up x forward, normalised: (f.z, 0, -f.x).
  let rx = f.z;
  let rz = -f.x;
  const rl = Math.hypot(rx, rz) || 1;
  rx /= rl;
  rz /= rl;
  // Up = forward x right.
  let ux = f.y * rz - f.z * 0;
  let uy = f.z * rx - f.x * rz;
  let uz = f.x * 0 - f.y * rx;
  // Normalise up (it already is, but stay safe).
  const ul = Math.hypot(ux, uy, uz) || 1;
  ux /= ul;
  uy /= ul;
  uz /= ul;
  // Roll the right/up pair around the forward axis.
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const r2x = rx * cr + ux * sr;
  const r2y = 0 * cr + uy * sr; // rx has y = 0, so right.y stays 0 before roll
  const r2z = rz * cr + uz * sr;
  const u2x = ux * cr - rx * sr;
  const u2y = uy * cr - 0 * sr;
  const u2z = uz * cr - rz * sr;
  return {
    f,
    r: { x: r2x, y: r2y, z: r2z },
    u: { x: u2x, y: u2y, z: u2z },
  };
}

// One physics step. `input` = { pitch: -1..1, roll: -1..1, throttleDelta }.
// Returns an event string ('crash' | 'landed' | '') for the game to react to.
export function stepPhysics(s, input, dt) {
  if (s.crashed || s.landed) return '';
  s.time += dt;

  const prevY = s.y;

  // Control authority grows with airspeed; below ~15 m/s the plane is mush.
  const authority = clamp((s.speed - 12) / 55, 0, 1);
  s.pitch = clamp(s.pitch + input.pitch * PLANE.pitchRate * authority * dt, -PLANE.maxPitch, PLANE.maxPitch);
  s.roll = clamp(s.roll + input.roll * PLANE.rollRate * authority * dt, -PLANE.maxRoll, PLANE.maxRoll);
  // Gentle auto-levelling when the stick is centred.
  if (Math.abs(input.roll) < 0.05) s.roll *= Math.max(0, 1 - 0.35 * dt);
  if (Math.abs(input.pitch) < 0.05) s.pitch *= Math.max(0, 1 - 0.12 * dt);

  // Coordinated turn: bank pulls the nose around. Arcade-boosted (x4) so
  // the valley's ring course stays flyable at cruise speed.
  const turnRate = (9.81 * Math.tan(s.roll) * 4.0) / Math.max(s.speed, 28);
  s.heading += turnRate * dt;

  // Throttle.
  if (s.fuel <= 0) {
    s.throttle = 0;
  } else {
    s.throttle = clamp(s.throttle + input.throttleDelta * dt, 0, 1);
    s.fuel = Math.max(0, s.fuel - (PLANE.fuelBurnIdle + s.throttle * PLANE.fuelBurnFull) * dt);
  }

  // Speed: throttle pushes toward its target, climbing bleeds speed.
  const targetSpeed = 26 + s.throttle * (PLANE.maxSpeed - 26);
  s.speed += (targetSpeed - s.speed) * 0.35 * dt;
  s.speed -= Math.sin(s.pitch) * 9 * dt;
  s.speed = clamp(s.speed, 0, PLANE.maxSpeed + 12);

  // Move along the nose.
  const f = forwardVector(s.heading, s.pitch);
  s.x += f.x * s.speed * dt;
  s.z += f.z * s.speed * dt;
  s.y += f.y * s.speed * dt;
  // Stall: too slow and the wing quits — the plane sinks and the nose
  // drops on its own, the way a real stall behaves (and recovers).
  if (s.speed < PLANE.stallSpeed) {
    s.y -= (PLANE.stallSpeed - s.speed) * 1.15 * dt;
    s.pitch += (-0.12 - s.pitch) * 0.8 * dt;
  }
  s.verticalSpeed = (s.y - prevY) / dt;

  // Soft world edge: steer back if the pilot flies out of the valley.
  if (Math.abs(s.x) > WORLD.worldRadius || Math.abs(s.z) > WORLD.worldRadius) {
    s.heading += Math.PI * dt * 0.25;
    s.message = 'Turning back — edge of the valley';
    s.messageUntil = s.time + 2;
  }

  // Ground contact: the wheels hang 1.42 m below the plane's centre, so
  // contact happens when the centre is 1.45 m above the ground.
  const ground = heightAt(s.x, s.z);
  const clearance = s.y - ground;
  if (clearance <= 1.45) {
    const onStrip = isOnRunway(s.x, s.z);
    const gentle = Math.abs(s.verticalSpeed) < 6.5;
    const slow = s.speed < 58;
    const level = Math.abs(s.roll) < 0.3 && Math.abs(s.pitch) < 0.22;
    if (onStrip && s.gearDown && gentle && slow && level) {
      s.y = ground + 1.45;
      s.landed = true;
      s.speed = Math.max(0, s.speed - 30 * dt);
      return 'landed';
    }
    // Parked or taxiing after a survivable touchdown: stay on the ground,
    // roll out, no repeated damage. A rollout on the strip still counts.
    if (s.verticalSpeed >= -0.5 && s.speed < 10) {
      s.y = ground + 1.45;
      return '';
    }
    // Takeoff roll: on the wheels, throttle up, nose up, not descending —
    // the plane is rolling to lift off, not crashing into the ground.
    if (s.throttle > 0.3 && s.pitch > 0.04 && s.verticalSpeed >= -1) {
      s.y = ground + 1.45;
      return '';
    }
    if (s.time - s.lastContact < 2) {
      s.y = ground + 1.45;
      s.speed *= 0.985;
      if (onStrip && s.gearDown && slow && level) {
        s.landed = true;
        return 'landed';
      }
      return '';
    }
    s.lastContact = s.time;
    if (onStrip && gentle && slow && !s.gearDown) {
      // Belly landing on the strip: survivable, but it hurts.
      s.damage += PLANE.damageHardLanding;
      s.y = ground + 1.45;
      s.speed *= 0.55;
      s.message = 'Belly landing! Gear was up — heavy damage';
      s.messageUntil = s.time + 3;
      if (s.damage >= PLANE.damageLimit) {
        s.crashed = true;
        s.crashReason = 'The plane broke apart on the runway.';
        return 'crash';
      }
      return 'hard-landing';
    }
    if (gentle && slow && !onStrip) {
      // Soft field landing off-strip: rough, damaging, not a crash.
      s.damage += PLANE.damageHardLanding;
      s.y = ground + 1.45;
      s.speed *= 0.4;
      s.message = 'Rough field landing — the plane is hurt';
      s.messageUntil = s.time + 3;
      if (s.damage >= PLANE.damageLimit) {
        s.crashed = true;
        s.crashReason = 'The plane broke apart in the field.';
        return 'crash';
      }
      return 'hard-landing';
    }
    s.crashed = true;
    s.crashReason =
      s.speed > 70
        ? 'Impact at high speed — the courier is gone.'
        : 'Stalled into the ground.';
    return 'crash';
  }
  return '';
}

// Height above the ground right now.
export function altitudeAgl(s) {
  return Math.max(0, s.y - heightAt(s.x, s.z));
}

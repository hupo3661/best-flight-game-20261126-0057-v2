// Sky Courier — deterministic screenshot scenes behind ?shot=<name>.
// One job: when the page opens with a shot query, skip the menu, place the
// plane, the camera and the HUD in a photogenic pose, and after ~1.5 s of
// simulated flight set window.__shotReady so the capture is reproducible.
// These scenes are the game's own code running, never a still image.

import { MISSIONS } from './config.js';

// Staged states: [mission, plane pose, camera view, HUD note].
const SHOTS = {
  // Cover: chasing the courier through ring 4, valley and HUD lit.
  cover: {
    mission: 0,
    pose: { x: -140, y: 178, z: -260, heading: 0.06, pitch: 0.02, roll: -0.28, speed: 74, throttle: 0.7 },
    view: 'chase',
    missionState: { nextRing: 3, score: 300, passed: [true, true, true] },
    flySeconds: 1.6,
  },
  // Cockpit: on final, runway ahead, dials lit.
  cockpit: {
    mission: 2,
    pose: { x: 14, y: 190, z: -1050, heading: 0.01, pitch: -0.06, roll: 0.04, speed: 56, throttle: 0.32 },
    view: 'cockpit',
    gearDown: true,
    flySeconds: 1.6,
  },
  // Low over the threshold, gear down, mountains behind.
  land: {
    mission: 2,
    pose: { x: -6, y: 42, z: -620, heading: -0.01, pitch: -0.04, roll: 0, speed: 52, throttle: 0.3 },
    view: 'chase',
    gearDown: true,
    flySeconds: 1.4,
  },
  // Title screen over the parked plane.
  menu: {
    mission: null,
    pose: null,
    view: 'menu',
    flySeconds: 1.2,
  },
};

export function parseShot() {
  const q = new URLSearchParams(window.location.search);
  const name = q.get('shot');
  if (!name || !SHOTS[name]) return null;
  return { name, ...SHOTS[name] };
}

// Apply a shot scene to a fresh game: returns { missionIndex, view }.
export function applyShot(game, shot) {
  if (shot.mission === null) return { missionIndex: -1, view: 'menu' };
  const mission = MISSIONS[shot.mission];
  game.startMission(shot.mission);
  Object.assign(game.state, shot.pose);
  if (shot.gearDown) game.state.gearDown = true;
  if (shot.missionState && game.mission.rings) {
    game.mission.rings.forEach((r, i) => {
      r.passed = (shot.missionState.passed || []).includes(i) || i < shot.missionState.nextRing;
    });
    game.mission.nextRing = shot.missionState.nextRing;
    game.mission.score = shot.missionState.score;
  }
  return { missionIndex: shot.mission, view: shot.view };
}

// Called every frame in shot mode: after the staged flight time, flag ready.
export function shotTick(shot, elapsed) {
  if (window.__shotReady) return;
  if (elapsed >= (shot.flySeconds || 1.5)) window.__shotReady = true;
}

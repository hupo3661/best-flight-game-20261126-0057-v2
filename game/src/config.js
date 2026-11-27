// Sky Courier — tuning, palette and mission definitions.
// One job: every number the rest of the game agrees on lives here.

const GAME_TITLE = 'SKY COURIER';
const GAME_SUBTITLE = 'Ridge Run · a bush-plane flight game';

const WORLD = {
  seed: 20261126,
  // Runway: flat strip along Z at x = 0, from z = -400 to z = 400.
  runwayHalfWidth: 18,
  runwayHalfLength: 400,
  runwayElevation: 0,
  // Valley walls rise with |x|; the flyable valley is about x in [-900, 900].
  valleyHalfWidth: 900,
  // Terrain is generated out to this radius for the far mesh.
  worldRadius: 3200,
};

const PLANE = {
  maxSpeed: 135, // m/s at full throttle, level flight
  cruiseSpeed: 78,
  stallSpeed: 32,
  minSpeed: 0,
  maxPitch: 0.62, // rad
  maxRoll: 1.25, // rad
  pitchRate: 0.95, // rad/s at full authority
  rollRate: 1.7, // rad/s at full authority
  // Fuel: 100 units; full throttle burns ~0.5/s, idle ~0.12/s.
  fuelCapacity: 100,
  fuelBurnIdle: 0.12,
  fuelBurnFull: 0.5,
  damageHardLanding: 34,
  damageLimit: 100,
};

const CAMERA = {
  chaseDistance: 16,
  chaseHeight: 4.5,
  cockpitForward: 1.6,
  cockpitHeight: 1.35,
  fovDegrees: 68,
  near: 0.6,
};

// Warm late-afternoon alpine valley: one coherent palette.
const PALETTE = {
  skyTop: '#2f6fb4',
  skyMid: '#7fb2dd',
  skyHorizon: '#f6cf96',
  sun: '#fff3c4',
  sunGlow: 'rgba(255, 214, 130, 0.55)',
  grassLow: '#4f8439',
  grassHigh: '#8cbb60',
  rock: '#8a7f74',
  rockDark: '#6e635a',
  snow: '#eef3f6',
  sand: '#dec088',
  water: '#2b78ad',
  forest: '#2f5d33',
  forestDark: '#24492a',
  trunk: '#6b4a2f',
  peakFar: '#9db6d4',
  peakNear: '#7e9cc0',
  peakShade: '#64809f',
  ringHalo: 'rgba(255, 201, 60, 0.16)',
  runway: '#3a3d42',
  runwayEdge: '#e8e8e8',
  ring: '#ffc93c',
  ringGlow: 'rgba(255, 201, 60, 0.45)',
  ringDone: '#7be495',
  hud: '#eaf6ff',
  hudDim: 'rgba(234, 246, 255, 0.55)',
  hudAmber: '#ffc93c',
  hudRed: '#ff5d5d',
  hudGreen: '#7be495',
  panel: 'rgba(10, 18, 28, 0.72)',
  panelEdge: 'rgba(234, 246, 255, 0.35)',
};

// The three missions. Same valley, same plane, different goals.
const MISSIONS = [
  {
    id: 'rings',
    key: '1',
    name: 'Ring Run',
    tagline: 'Thread 8 golden rings down the valley against the clock.',
    brief:
      'Fly all 8 rings in order, 100 points each. ' +
      'Finish fast with fuel to spare for the time bonus.',
    start: { x: 0, y: 150, z: -1450, heading: 0, pitch: 0, roll: 0, speed: 62, throttle: 0.62 },
    fuel: 100,
  },
  {
    id: 'supply',
    key: '2',
    name: 'Supply Drop',
    tagline: 'Drop crates on 3 mountain hamlets, then land on the strip.',
    brief:
      'Fly low and slow over each smoke column, press SPACE to drop. ' +
      'A crate in the circle scores 150. Then land.',
    start: { x: -120, y: 210, z: -1500, heading: 0, pitch: 0, roll: 0, speed: 66, throttle: 0.65 },
    fuel: 100,
  },
  {
    id: 'landing',
    key: '3',
    name: 'Landing Challenge',
    tagline: 'One approach, one runway. Grease it on the centreline.',
    brief:
      'On final, 900 m out and 260 m up. Gear down (G), under 55 m/s, ' +
      'gentle descent. Scored on centreline, softness, speed.',
    start: { x: 26, y: 260, z: -1250, heading: 0, pitch: -0.05, roll: 0, speed: 58, throttle: 0.3 },
    fuel: 100,
  },
];

// Ring course for Ring Run: down the valley, weaving side to side.
const RING_COURSE = [
  { x: 40, y: 150, z: -1150 },
  { x: -140, y: 165, z: -820 },
  { x: 150, y: 140, z: -480 },
  { x: -90, y: 175, z: -140 },
  { x: 130, y: 150, z: 200 },
  { x: -160, y: 185, z: 540 },
  { x: 60, y: 160, z: 880 },
  { x: 0, y: 130, z: 1220 },
];
const RING_RADIUS = 30;

// Supply drop zones: hamlets on the valley floor, marked with smoke.
const DROP_ZONES = [
  { x: -260, z: -700, name: 'Pine Hamlet' },
  { x: 300, z: 150, name: 'River Hamlet' },
  { x: -180, z: 950, name: 'North Hamlet' },
];
const DROP_RADIUS = 30;

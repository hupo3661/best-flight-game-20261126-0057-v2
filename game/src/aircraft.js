// Sky Courier — the aircraft: a bush courier plane as flat-shaded polygons.
// One job: the plane's shape in body space (x right, y up, z nose-forward)
// plus a spinning propeller, ready for the renderer to project.

// Each face: [vertices, base colour, shade strength].
// Vertices are [x, y, z] in metres; the plane is ~9 m long, 11 m span.
const FUSELAGE = '#d8442e'; // courier red
const FUSELAGE_DARK = '#a82f1f';
const WING = '#f2ead8'; // cream wings
const WING_DARK = '#d8cdb2';
const GLASS = '#9fd4e8';
const METAL = '#3c4148';
const STRIPE = '#ffc93c';

function face(verts, color) {
  return { verts, color };
}

// Fuselage: a tapered body, nose at z = +4.6, tail at z = -4.4.
function fuselageFaces() {
  const nose = [0, 0.1, 4.6];
  const topFront = [0, 0.95, 3.1];
  const topRear = [0, 0.8, -3.6];
  const tailTip = [0, 0.35, -4.4];
  const botFront = [0, -0.55, 3.0];
  const botRear = [0, -0.35, -3.6];
  // Half-widths: front 0.62, mid 0.72, rear 0.3.
  const rf = 0.62;
  const rm = 0.72;
  const rr = 0.3;
  const left = (y, z, w) => [-w, y, z];
  const right = (y, z, w) => [w, y, z];
  return [
    // Nose cone (4 triangles around the spinner).
    face([nose, right(0.95, 3.1, rf), right(-0.55, 3.0, rf)], FUSELAGE),
    face([nose, right(-0.55, 3.0, rf), left(-0.55, 3.0, rf)], FUSELAGE_DARK),
    face([nose, left(-0.55, 3.0, rf), left(0.95, 3.1, rf)], FUSELAGE),
    face([nose, left(0.95, 3.1, rf), right(0.95, 3.1, rf)], GLASS),
    // Top deck: front -> rear.
    face(
      [right(0.95, 3.1, rf), right(0.8, -3.6, rr), left(0.8, -3.6, rr), left(0.95, 3.1, rf)],
      FUSELAGE,
    ),
    // Belly.
    face(
      [right(-0.55, 3.0, rf), left(-0.55, 3.0, rf), left(-0.35, -3.6, rr), right(-0.35, -3.6, rr)],
      FUSELAGE_DARK,
    ),
    // Right side (with a yellow cheatline stripe as a thin quad).
    face(
      [right(0.95, 3.1, rf), right(0.8, -3.6, rr), right(-0.35, -3.6, rr), right(-0.55, 3.0, rf)],
      FUSELAGE,
    ),
    face(
      [
        [rf, 0.28, 2.9],
        [rr, 0.3, -3.4],
        [rr, 0.05, -3.4],
        [rf, 0.02, 2.9],
      ],
      STRIPE,
    ),
    // Left side.
    face(
      [left(0.95, 3.1, rf), left(-0.55, 3.0, rf), left(-0.35, -3.6, rr), left(0.8, -3.6, rr)],
      FUSELAGE,
    ),
    face(
      [
        [-rf, 0.28, 2.9],
        [-rf, 0.02, 2.9],
        [-rr, 0.05, -3.4],
        [-rr, 0.3, -3.4],
      ],
      STRIPE,
    ),
    // Tail cap.
    face(
      [right(0.8, -3.6, rr), tailTip, left(0.8, -3.6, rr), left(-0.35, -3.6, rr), right(-0.35, -3.6, rr)],
      FUSELAGE_DARK,
    ),
    // Canopy: a glasshouse over the cabin.
    face(
      [
        [-0.5, 0.95, 2.2],
        [0.5, 0.95, 2.2],
        [0.42, 1.35, 0.4],
        [-0.42, 1.35, 0.4],
      ],
      GLASS,
    ),
    face(
      [
        [-0.42, 1.35, 0.4],
        [0.42, 1.35, 0.4],
        [0.3, 0.85, -1.2],
        [-0.3, 0.85, -1.2],
      ],
      GLASS,
    ),
  ];
}

function wingFaces() {
  // High wing over the cabin, slight dihedral.
  const faces = [];
  const chord = 1.5;
  const zLead = 1.4;
  const zTrail = zLead - chord;
  const yRoot = 1.28;
  const yTip = 1.62;
  const span = 5.6;
  // Right wing: root (0.5) to tip (5.6).
  faces.push(
    face(
      [
        [0.5, yRoot, zLead],
        [span, yTip, zLead - 0.25],
        [span, yTip, zTrail - 0.25],
        [0.5, yRoot, zTrail],
      ],
      WING,
    ),
    face(
      [
        [-0.5, yRoot, zLead],
        [-0.5, yRoot, zTrail],
        [-span, yTip, zTrail - 0.25],
        [-span, yTip, zLead - 0.25],
      ],
      WING,
    ),
    // Wing tips (red caps).
    face(
      [
        [span, yTip, zLead - 0.25],
        [span, yTip + 0.06, zLead - 0.25],
        [span, yTip + 0.06, zTrail - 0.25],
        [span, yTip, zTrail - 0.25],
      ],
      FUSELAGE,
    ),
    face(
      [
        [-span, yTip, zTrail - 0.25],
        [-span, yTip + 0.06, zTrail - 0.25],
        [-span, yTip + 0.06, zLead - 0.25],
        [-span, yTip, zLead - 0.25],
      ],
      FUSELAGE,
    ),
  );
  // Struts from fuselage to wing.
  faces.push(
    face(
      [
        [0.55, 0.1, 1.2],
        [0.62, 0.16, 1.2],
        [1.9, yRoot - 0.05, 1.0],
        [1.85, yRoot - 0.05, 1.0],
      ],
      METAL,
    ),
    face(
      [
        [-0.55, 0.1, 1.2],
        [-1.85, yRoot - 0.05, 1.0],
        [-1.9, yRoot - 0.05, 1.0],
        [-0.62, 0.16, 1.2],
      ],
      METAL,
    ),
  );
  return faces;
}

function tailFaces() {
  const faces = [];
  // Horizontal stabiliser.
  faces.push(
    face(
      [
        [0.4, 0.55, -3.3],
        [2.1, 0.62, -3.9],
        [2.1, 0.62, -4.35],
        [0.4, 0.55, -4.1],
      ],
      WING_DARK,
    ),
    face(
      [
        [-0.4, 0.55, -3.3],
        [-0.4, 0.55, -4.1],
        [-2.1, 0.62, -4.35],
        [-2.1, 0.62, -3.9],
      ],
      WING_DARK,
    ),
  );
  // Vertical fin.
  faces.push(
    face(
      [
        [0, 0.6, -3.2],
        [0, 2.0, -3.9],
        [0, 2.0, -4.35],
        [0, 0.6, -4.3],
      ],
      FUSELAGE,
    ),
  );
  return faces;
}

function gearFaces(gearDown) {
  if (!gearDown) return [];
  // Two fixed main legs + wheels, and a tail wheel.
  const leg = (x, z) =>
    face(
      [
        [x - 0.06, -0.4, z],
        [x + 0.06, -0.4, z],
        [x + 0.06, -1.15, z],
        [x - 0.06, -1.15, z],
      ],
      METAL,
    );
  const wheel = (x, z) =>
    face(
      [
        [x - 0.09, -1.0, z + 0.28],
        [x + 0.09, -1.0, z + 0.28],
        [x + 0.09, -1.42, z + 0.28],
        [x - 0.09, -1.42, z + 0.28],
      ],
      '#1c1e22',
    );
  return [leg(0.55, 1.6), leg(-0.55, 1.6), wheel(0.55, 1.6), wheel(-0.55, 1.6)];
}

// The whole plane, as faces. Gear legs appear only when the gear is down.
export function planeFaces(gearDown) {
  return [...fuselageFaces(), ...wingFaces(), ...tailFaces(), ...gearFaces(gearDown)];
}

// Propeller: hub at the nose, two blades rotating with time, plus the faint disc.
export function propellerState(time, throttle) {
  return { angle: time * (6 + throttle * 34), spin: 0.35 + throttle * 0.65 };
}

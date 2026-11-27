// Sky Courier — the aircraft: a twin-jet airliner as flat-shaded polygons.
// One job: the plane's shape in body space (x right, y up, z nose-forward),
// ready for the renderer to project.

// Each face: [vertices, base colour, shade strength].
// Vertices are [x, y, z] in metres; the jet is ~20 m long, 26 m span.
const AIR_WHITE = '#eef1f4'; // airliner white
const AIR_SHADE = '#ccd3d9'; // shaded white panels (underside)
const AIR_BLUE = '#1d5fa8'; // livery blue: cheatline, tail fin, engines
const AIR_BLUE_DARK = '#17497f';
const AIR_WINDOW = '#22384a'; // window row and cockpit glass
const AIR_GREY = '#98a2a9'; // wing undersides, pylons
const AIR_METAL = '#565e66';
const AIR_INTAKE = '#14181c'; // jet intake / exhaust faces
const AIR_TIRE = '#1c1e22';

function face(verts, color) {
  return { verts, color };
}

// Fuselage: a smooth tube built from hexagonal rings — rounded nose,
// a long constant section for the cabin, and an upswept tail cone.
// Nose at z = +9.6, tail tip at z = -9.8, radius 1.5 m, centreline
// at y = +0.55, so the belly clears the gear line at y = -1.45.
function fuselageFaces() {
  const R = 1.5;
  // Hexagon cross-section points (x, y) around the tube: from the top,
  // down the right side, under the belly and up the left.
  const SECTION = [
    [0, 1],
    [0.866, 0.5],
    [0.866, -0.5],
    [0, -1],
    [-0.866, -0.5],
    [-0.866, 0.5],
  ];
  const RINGS = [
    { z: 9.6, s: 0.1, cy: 0.55 },
    { z: 8.6, s: 0.6, cy: 0.55 },
    { z: 7.0, s: 0.93, cy: 0.55 },
    { z: 5.2, s: 1.0, cy: 0.55 },
    { z: -4.6, s: 1.0, cy: 0.55 },
    { z: -7.0, s: 0.8, cy: 0.95 },
    { z: -9.0, s: 0.42, cy: 1.45 },
    { z: -9.8, s: 0.08, cy: 1.7 },
  ];
  const pt = (ring, k) => {
    const p = SECTION[k];
    return [p[0] * R * ring.s, ring.cy + p[1] * R * ring.s, ring.z];
  };
  const faces = [];
  for (let i = 0; i < RINGS.length - 1; i++) {
    for (let k = 0; k < 6; k++) {
      const k2 = (k + 1) % 6;
      // The two underside panels run a shade darker; the rest is white.
      const color = k === 2 || k === 3 ? AIR_SHADE : AIR_WHITE;
      faces.push(
        face([pt(RINGS[i], k), pt(RINGS[i], k2), pt(RINGS[i + 1], k2), pt(RINGS[i + 1], k)], color),
      );
    }
  }
  // The airliner give-aways down each side of the cabin: a row of
  // small dark passenger windows with the blue cheatline under them.
  for (const sx of [1, -1]) {
    const xw = sx * (0.866 * R + 0.03);
    for (let i = 0; i < 12; i++) {
      const z0 = 4.7 - i * 0.78;
      faces.push(
        face(
          [
            [xw, 1.28, z0],
            [xw, 1.28, z0 - 0.48],
            [xw, 0.94, z0 - 0.48],
            [xw, 0.94, z0],
          ],
          AIR_WINDOW,
        ),
      );
    }
    faces.push(
      face(
        [
          [xw, 0.82, 5.0],
          [xw, 0.82, -4.4],
          [xw, 0.52, -4.4],
          [xw, 0.52, 5.0],
        ],
        AIR_BLUE,
      ),
    );
    // Cockpit panes wrapping the front of the nose.
    faces.push(
      face(
        [
          [sx * 0.25, 1.5, 9.15],
          [sx * 0.85, 1.32, 8.45],
          [sx * 0.88, 1.0, 8.4],
          [sx * 0.28, 1.12, 9.05],
        ],
        AIR_WINDOW,
      ),
    );
  }
  return faces;
}

function wingFaces() {
  // Low-mounted swept wing with a gentle dihedral, blue winglets at
  // the tips, and a jet engine hung under each side on a pylon.
  const faces = [];
  const wing = (sx) => {
    const rootL = [sx * 1.0, -0.35, 2.4];
    const rootT = [sx * 1.0, -0.35, -2.0];
    const tipL = [sx * 13.0, 0.75, -1.2];
    const tipT = [sx * 13.0, 0.75, -3.6];
    faces.push(face([rootL, tipL, tipT, rootT], AIR_WHITE)); // top
    faces.push(face([rootT, tipT, tipL, rootL], AIR_GREY)); // underside
    // Tip cap.
    faces.push(
      face(
        [tipL, tipT, [tipT[0], tipT[1] - 0.14, tipT[2]], [tipL[0], tipL[1] - 0.14, tipL[2]]],
        AIR_SHADE,
      ),
    );
    // Winglet: a small blue fin standing on the tip.
    faces.push(
      face(
        [
          [sx * 13.0, 0.72, -1.5],
          [sx * 13.0, 0.72, -3.5],
          [sx * 13.0, 2.05, -3.95],
          [sx * 13.0, 2.05, -2.0],
        ],
        AIR_BLUE,
      ),
    );
    // Jet engine: a nacelle box on a pylon under the wing, dark
    // intake at the front, dark exhaust at the back, blue outer side.
    const ex = sx * 4.5;
    const hw = 0.68;
    const top = -0.12;
    const bot = -1.44;
    const fr = 3.1;
    const bk = -0.7;
    faces.push(face([[ex - hw, top, fr], [ex + hw, top, fr], [ex + hw, bot, fr], [ex - hw, bot, fr]], AIR_INTAKE));
    faces.push(face([[ex - hw, top, bk], [ex + hw, top, bk], [ex + hw, bot, bk], [ex - hw, bot, bk]], AIR_INTAKE));
    faces.push(face([[ex - hw, top, bk], [ex + hw, top, bk], [ex + hw, top, fr], [ex - hw, top, fr]], AIR_WHITE));
    faces.push(face([[ex - hw, bot, fr], [ex + hw, bot, fr], [ex + hw, bot, bk], [ex - hw, bot, bk]], AIR_GREY));
    const outX = ex + sx * hw;
    const inX = ex - sx * hw;
    faces.push(face([[outX, top, fr], [outX, top, bk], [outX, bot, bk], [outX, bot, fr]], AIR_BLUE));
    faces.push(face([[inX, top, bk], [inX, top, fr], [inX, bot, fr], [inX, bot, bk]], AIR_SHADE));
    // Pylon: a grey slab from the nacelle roof up into the wing.
    faces.push(
      face(
        [
          [ex - 0.16, -0.16, 1.5],
          [ex + 0.16, -0.16, 1.5],
          [ex + 0.16, 0.02, -0.55],
          [ex - 0.16, 0.02, -0.55],
        ],
        AIR_GREY,
      ),
    );
  };
  wing(1);
  wing(-1);
  return faces;
}

function tailFaces() {
  const faces = [];
  // Tall swept vertical fin in livery blue with a white band across
  // it — the airliner tail you recognise from across the airport.
  for (const sx of [1, -1]) {
    const x = sx * 0.07;
    faces.push(
      face(
        [
          [x, 1.5, -5.4],
          [x, 5.6, -8.2],
          [x, 5.6, -9.3],
          [x, 2.1, -9.5],
        ],
        AIR_BLUE,
      ),
    );
    faces.push(
      face(
        [
          [sx * 0.09, 3.3, -6.95],
          [sx * 0.09, 4.5, -8.05],
          [sx * 0.09, 4.5, -8.7],
          [sx * 0.09, 3.3, -7.55],
        ],
        AIR_WHITE,
      ),
    );
  }
  // Dorsal fillet sweeping from the fin down the rear fuselage.
  faces.push(face([[0, 1.75, -5.2], [0, 2.9, -7.3], [0, 2.0, -7.6]], AIR_BLUE_DARK));
  // Horizontal stabilisers: small swept wings at the tail cone.
  for (const sx of [1, -1]) {
    const rootL = [sx * 0.25, 1.5, -8.3];
    const rootT = [sx * 0.25, 1.5, -9.5];
    const tipL = [sx * 4.9, 1.95, -9.2];
    const tipT = [sx * 4.9, 1.95, -10.1];
    faces.push(face([rootL, tipL, tipT, rootT], AIR_WHITE));
    faces.push(face([rootT, tipT, tipL, rootL], AIR_GREY));
  }
  return faces;
}

function gearFaces(gearDown) {
  if (!gearDown) return [];
  const faces = [];
  // Nose gear: a single leg and a wheel block under the cockpit.
  // Wheel bottoms sit at y = -1.45, matching the physics contact line.
  faces.push(
    face(
      [
        [-0.07, -0.7, 6.35],
        [0.07, -0.7, 6.35],
        [0.07, -1.3, 6.35],
        [-0.07, -1.3, 6.35],
      ],
      AIR_METAL,
    ),
    face(
      [
        [-0.11, -1.02, 6.62],
        [0.11, -1.02, 6.62],
        [0.11, -1.45, 6.62],
        [-0.11, -1.45, 6.62],
      ],
      AIR_TIRE,
    ),
  );
  // Main gears: a leg and a two-wheel bogie under each wing root.
  for (const sx of [1, -1]) {
    const gx = sx * 2.3;
    faces.push(
      face(
        [
          [gx - 0.09, -0.8, -0.3],
          [gx + 0.09, -0.8, -0.3],
          [gx + 0.09, -1.28, -0.3],
          [gx - 0.09, -1.28, -0.3],
        ],
        AIR_METAL,
      ),
    );
    for (const wz of [-0.78, 0.18]) {
      faces.push(
        face(
          [
            [gx - 0.13, -1.02, wz + 0.3],
            [gx + 0.13, -1.02, wz + 0.3],
            [gx + 0.13, -1.45, wz + 0.3],
            [gx - 0.13, -1.45, wz + 0.3],
          ],
          AIR_TIRE,
        ),
      );
    }
  }
  return faces;
}

// The whole plane, as faces. Gear legs appear only when the gear is down.
function planeFaces(gearDown) {
  return [...fuselageFaces(), ...wingFaces(), ...tailFaces(), ...gearFaces(gearDown)];
}

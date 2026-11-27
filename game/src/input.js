// Sky Courier — input: keyboard and mouse.
// One job: turn keys and pointer movement into a control state the flight
// model reads, and report one-shot actions (gear, camera, drop, pause).

function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouseX: 0.5, // pointer position as a fraction of the canvas
    mouseY: 0.5,
    mouseActive: false,
    mouseDown: false,
    // Touch-drag steering lives on its own channel so the gentler touch
    // tuning (deadzone, response curve, smoothing, capped deflection)
    // never changes how the mouse or the keys feel. The touch handlers
    // write the targets; stick() eases the smoothed values toward them.
    touchDown: false, // a steering finger is currently on the canvas
    touchActive: false, // touch channel engaged (incl. release glide-out)
    touchTargetRoll: 0, // shaped deflection the finger is asking for
    touchTargetPitch: 0,
    touchRoll: 0, // smoothed deflection actually fed to the flight model
    touchPitch: 0,
    // One-shot actions, consumed by the game loop each frame.
    pressed: new Set(),
  };

  const KEYMAP = {
    ArrowUp: 'pitchDown',
    KeyW: 'pitchDown',
    ArrowDown: 'pitchUp',
    KeyS: 'pitchUp',
    ArrowLeft: 'rollLeft',
    KeyA: 'rollLeft',
    ArrowRight: 'rollRight',
    KeyD: 'rollRight',
    ShiftLeft: 'throttleUp',
    ShiftRight: 'throttleUp',
    ControlLeft: 'throttleDown',
    ControlRight: 'throttleDown',
    KeyG: 'gear',
    KeyC: 'camera',
    Space: 'action',
    KeyP: 'pause',
    KeyR: 'restart',
    KeyM: 'mute',
    Enter: 'confirm',
    Digit1: 'mission1',
    Digit2: 'mission2',
    Digit3: 'mission3',
    Escape: 'pause',
  };

  function onKeyDown(e) {
    const action = KEYMAP[e.code];
    if (!action) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat) input.pressed.add(action);
    input.keys.add(action);
  }

  function onKeyUp(e) {
    const action = KEYMAP[e.code];
    if (action) input.keys.delete(action);
  }

  function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - rect.left) / rect.width;
    input.mouseY = (e.clientY - rect.top) / rect.height;
    input.mouseActive = true;
  }

  function onMouseDown(e) {
    input.mouseDown = true;
    input.pressed.add('action');
    e.preventDefault();
  }

  function onMouseUp() {
    input.mouseDown = false;
  }

  function onBlur() {
    input.keys.clear();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('blur', onBlur);

  // Ease one smoothed touch axis toward its target: an exponential
  // approach for smoothness, hard-capped by a slew rate so the stick can
  // never snap — and with it the plane's pitch/roll rate stays bounded
  // no matter how fast the finger moves. stick() runs once per fixed
  // 1/60 s step, so the caps are per-second rates.
  function easeTouchAxis(cur, target, slewPerSec) {
    const diff = target - cur;
    let step = diff * 0.25;
    const maxStep = slewPerSec / 60;
    if (step > maxStep) step = maxStep;
    if (step < -maxStep) step = -maxStep;
    if (Math.abs(step) > Math.abs(diff)) step = diff;
    return cur + step;
  }

  // Continuous stick deflection, -1..1 on each axis.
  input.stick = function stick() {
    let pitch = 0;
    let roll = 0;
    if (input.keys.has('pitchUp')) pitch += 1;
    if (input.keys.has('pitchDown')) pitch -= 1;
    if (input.keys.has('rollLeft')) roll -= 1;
    if (input.keys.has('rollRight')) roll += 1;
    // Mouse steering: pointer offset from centre steers gently.
    if (input.mouseActive) {
      const dx = (input.mouseX - 0.5) * 2;
      const dy = (input.mouseY - 0.5) * 2;
      if (Math.abs(dx) > 0.12) roll += Math.max(-1, Math.min(1, dx * 0.9));
      if (Math.abs(dy) > 0.12) pitch += Math.max(-1, Math.min(1, -dy * 0.7));
    }
    // Touch steering: feed the smoothed, capped touch deflection.
    if (input.touchActive) {
      input.touchRoll = easeTouchAxis(input.touchRoll, input.touchTargetRoll, 2.6);
      input.touchPitch = easeTouchAxis(input.touchPitch, input.touchTargetPitch, 2.2);
      roll += input.touchRoll;
      pitch += input.touchPitch;
      // Finger lifted and the glide back to centre has settled: disengage.
      if (
        !input.touchDown &&
        Math.abs(input.touchRoll) < 0.01 &&
        Math.abs(input.touchPitch) < 0.01
      ) {
        input.touchRoll = 0;
        input.touchPitch = 0;
        input.touchActive = false;
      }
    }
    let throttleDelta = 0;
    if (input.keys.has('throttleUp')) throttleDelta += 0.55;
    if (input.keys.has('throttleDown')) throttleDelta -= 0.55;
    return {
      pitch: Math.max(-1, Math.min(1, pitch)),
      roll: Math.max(-1, Math.min(1, roll)),
      throttleDelta,
    };
  };

  input.wasPressed = function wasPressed(action) {
    return input.pressed.has(action);
  };

  input.endFrame = function endFrame() {
    input.pressed.clear();
  };

  return input;
}

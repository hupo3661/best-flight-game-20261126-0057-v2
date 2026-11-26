// Sky Courier — input: keyboard and mouse.
// One job: turn keys and pointer movement into a control state the flight
// model reads, and report one-shot actions (gear, camera, drop, pause).

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouseX: 0.5, // pointer position as a fraction of the canvas
    mouseY: 0.5,
    mouseActive: false,
    mouseDown: false,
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

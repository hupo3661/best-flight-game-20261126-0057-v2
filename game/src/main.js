// Sky Courier — the game: state machine, loop, menus and HUD wiring.
// One job: own the frame — read input, step physics and missions, draw the
// scene and the instruments, and keep the score. Everything else is a module.












const BEST_KEY = 'sky-courier-best-v1';

function loadBest() {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) || '{}');
  } catch (e) {
    return {};
  }
}

function saveBest(best) {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(best));
  } catch (e) {
    /* storage is best-effort */
  }
}

function createGame(canvas) {
  const ctx = canvas.getContext('2d');
  const input = createInput(canvas);
  const audio = createAudio();
  const scenery = {
    trees: buildTrees(),
    clouds: buildClouds(),
    bushes: buildBushes(),
    flowers: buildFlowers(),
    ferns: buildFerns(),
    houses: buildHouses(),
    terraces: buildTerraces(),
    fields: buildFields(),
    bridges: buildBridges(),
  };
  const best = loadBest();

  const game = {
    screen: 'menu', // menu | flying | paused | over
    missionIndex: 0,
    state: null,
    mission: null,
    view: 'chase',
    time: 0,
    shot: parseShot(),
    shotElapsed: 0,
    overTitle: '',
    overLines: [],
    muted: false,
    lastAlarm: 0,
  };

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    game.viewW = window.innerWidth;
    game.viewH = window.innerHeight;
    VIEW_W = window.innerWidth;
    VIEW_H = window.innerHeight;
  }
  window.addEventListener('resize', resize);
  resize();

  game.startMission = function startMission(index) {
    const def = MISSIONS[index];
    game.missionIndex = index;
    game.state = freshState(def.start);
    game.mission = freshMission(def.id);
    game.screen = 'flying';
    game.view = 'chase';
    game.overTitle = '';
    game.overLines = [];
    audio.resume();
  };

  function recordBest() {
    const id = MISSIONS[game.missionIndex].id;
    const prev = best[id] || 0;
    if (game.mission.score > prev) {
      best[id] = game.mission.score;
      saveBest(best);
      return true;
    }
    return false;
  }

  function endScreen(title, lines) {
    game.screen = 'over';
    game.overTitle = title;
    game.overLines = lines;
    recordBest();
  }

  function step(dt) {
    const s = game.state;
    const m = game.mission;
    const prev = { x: s.x, y: s.y, z: s.z };
    const stick = input.stick();
    const event = stepPhysics(s, stick, dt);
    const events = [];
    stepMission(m, s, prev, events, dt);
    for (const ev of events) {
      if (ev.type === 'ring') audio.chime();
      if (ev.type === 'drop-hit') audio.dropOk();
      if (ev.type === 'mission-complete') audio.chime();
    }
    if (event === 'crash') {
      audio.crash();
      endScreen('CRASHED', [
        s.crashReason,
        `Score ${m.score} — press R to fly again, or Enter for the menu.`,
      ]);
    } else if (event === 'hard-landing') {
      audio.thud();
      if (m.id === 'supply' && m.zones.every((z) => z.done)) {
        scoreLanding(m, s);
        endScreen('DELIVERY COMPLETE', [m.result, 'Press R to fly again, or Enter for the menu.']);
      }
    } else if (event === 'landed') {
      audio.thud();
      const pts = scoreLanding(m, s);
      if (m.id === 'landing') {
        endScreen('LANDED', [m.result, 'Press R to fly again, or Enter for the menu.']);
      } else if (m.id === 'supply') {
        if (m.zones.every((z) => z.done)) {
          endScreen('DELIVERY COMPLETE', [m.result, 'Press R to fly again, or Enter for the menu.']);
        } else {
          s.landed = false;
          s.message = 'Landed — but crates are still undelivered. Take off again!';
          s.messageUntil = s.time + 4;
          s.speed = 0;
          s.y += 0.5;
        }
      } else {
        s.landed = false;
        s.message = 'Landed on the strip — nice. Take off and chase the rings!';
        s.messageUntil = s.time + 4;
        s.speed = 0;
        s.y += 0.5;
      }
      void pts;
    }
    // Stall alarm, at most once a second.
    if (s.speed < 32 && s.time - game.lastAlarm > 1 && !s.crashed) {
      game.lastAlarm = s.time;
      audio.alarm();
    }
    audio.update(s.throttle, s.speed, s.speed < 32);
    if (game.shot) {
      game.shotElapsed += dt;
      shotTick(game.shot, game.shotElapsed);
    }
  }

  function handleActions() {
    const s = game.state;
    if (input.wasPressed('mute')) {
      game.muted = !game.muted;
      audio.setMuted(game.muted);
    }
    if (game.screen === 'menu') {
      if (input.wasPressed('mission1')) game.startMission(0);
      if (input.wasPressed('mission2')) game.startMission(1);
      if (input.wasPressed('mission3')) game.startMission(2);
      if (input.wasPressed('confirm') || input.wasPressed('action')) {
        game.startMission(game.missionIndex);
      }
      return;
    }
    if (game.screen === 'over') {
      if (input.wasPressed('restart')) game.startMission(game.missionIndex);
      if (input.wasPressed('confirm')) {
        game.screen = 'menu';
        game.state = null;
      }
      return;
    }
    if (input.wasPressed('pause')) {
      game.screen = game.screen === 'paused' ? 'flying' : 'paused';
    }
    if (game.screen !== 'flying') return;
    if (input.wasPressed('gear')) {
      s.gearDown = !s.gearDown;
      s.message = s.gearDown ? 'Gear down' : 'Gear up';
      s.messageUntil = s.time + 1.5;
    }
    if (input.wasPressed('camera')) {
      game.view = game.view === 'chase' ? 'cockpit' : 'chase';
    }
    if (input.wasPressed('action')) {
      dropCrate(game.mission, s);
    }
    if (input.wasPressed('restart')) game.startMission(game.missionIndex);
  }

  function menuLayout(w, h) {
    if (h < 560 && w >= h) {
      // Short landscape (phone on its side): one row of cards.
      const gap = 16;
      const cardW = Math.min(300, (w - 32 - gap * 2) / 3);
      const cardH = Math.min(180, h - 196);
      const y = 96;
      const x0 = (w - cardW * 3 - gap * 2) / 2;
      return {
        compact: true,
        titleY: 48,
        subY: 72,
        cards: MISSIONS.map((mm, i) => ({ x: x0 + i * (cardW + gap), y, w: cardW, h: cardH })),
        hintY: y + cardH + 28,
      };
    }
    if (w < 820) {
      // Portrait phone: cards stacked.
      const cardW = Math.min(336, w - 28);
      const cardH = 108;
      const gap = 12;
      const y0 = 154;
      return {
        compact: true,
        titleY: 66,
        subY: 94,
        cards: MISSIONS.map((mm, i) => ({
          x: (w - cardW) / 2,
          y: y0 + i * (cardH + gap),
          w: cardW,
          h: cardH,
        })),
        hintY: y0 + MISSIONS.length * (cardH + gap) + 14,
      };
    }
    const cardW = 300;
    const gap = 24;
    const cardH = 190;
    const y = 190;
    const x0 = (w - cardW * 3 - gap * 2) / 2;
    return {
      compact: false,
      titleY: 108,
      subY: 142,
      cards: MISSIONS.map((mm, i) => ({ x: x0 + i * (cardW + gap), y, w: cardW, h: cardH })),
      hintY: y + cardH + 44,
    };
  }

  function drawMenu() {
    const w = game.viewW;
    const h = game.viewH;
    drawMenuScene(ctx, game.time, scenery);
    // Dim the scene a little so the text reads.
    ctx.fillStyle = 'rgba(8, 16, 26, 0.45)';
    ctx.fillRect(0, 0, w, h);
    const layout = menuLayout(w, h);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = layout.compact ? '800 40px system-ui, sans-serif' : '800 64px system-ui, sans-serif';
    ctx.fillText(GAME_TITLE, w / 2, layout.titleY);
    ctx.fillStyle = PALETTE.hudAmber;
    ctx.font = layout.compact ? '600 15px system-ui, sans-serif' : '600 20px system-ui, sans-serif';
    ctx.fillText(GAME_SUBTITLE, w / 2, layout.subY);
    // Mission cards.
    MISSIONS.forEach((mm, i) => {
      const c = layout.cards[i];
      const selected = i === game.missionIndex;
      ctx.fillStyle = selected ? 'rgba(20, 44, 66, 0.92)' : 'rgba(10, 18, 28, 0.78)';
      roundRectPath(ctx, c.x, c.y, c.w, c.h, 12);
      ctx.fill();
      ctx.strokeStyle = selected ? PALETTE.hudAmber : PALETTE.panelEdge;
      ctx.lineWidth = selected ? 3 : 1;
      ctx.stroke();
      ctx.fillStyle = PALETTE.hudAmber;
      ctx.font = '700 15px system-ui, sans-serif';
      ctx.fillText(`${mm.key} · ${mm.name.toUpperCase()}`, c.x + c.w / 2, c.y + 30);
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 13px system-ui, sans-serif';
      wrapText(ctx, mm.tagline, c.x + c.w / 2, c.y + 56, c.w - 28, 18);
      if (c.h >= 180) {
        ctx.fillStyle = PALETTE.hudDim;
        ctx.font = '600 12px system-ui, sans-serif';
        wrapText(ctx, mm.brief, c.x + c.w / 2, c.y + 112, c.w - 32, 17);
      }
      const b = best[mm.id];
      ctx.fillStyle = PALETTE.hudGreen;
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.fillText(b ? `BEST ${b}` : 'NOT FLOWN YET', c.x + c.w / 2, c.y + c.h - 14);
    });
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText(
      layout.compact ? '点一张任务卡开始飞行' : 'Press 1 / 2 / 3 to choose a mission — Enter to fly',
      w / 2,
      layout.hintY,
    );
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText(
      layout.compact
        ? '拖动屏幕操控飞机 · 飞行按钮在右下角'
        : 'Arrows or WASD fly · mouse steers too · Shift / Ctrl throttle · G gear · C camera · Space drop · P pause · M mute',
      w / 2,
      layout.hintY + 26,
    );
    ctx.restore();
  }

  function wrapText(ctx, text, cx, y, maxWidth, lineHeight) {
    const words = text.split(' ');
    let line = '';
    let yy = y;
    let lines = 0;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, cx, yy);
        line = word;
        yy += lineHeight;
        if (++lines >= 3) return;
      } else {
        line = test;
      }
    }
    if (line && lines < 3) ctx.fillText(line, cx, yy);
  }

  function roundRectPath(ctx2, x, y, w, h, r) {
    ctx2.beginPath();
    ctx2.moveTo(x + r, y);
    ctx2.arcTo(x + w, y, x + w, y + h, r);
    ctx2.arcTo(x + w, y + h, x, y + h, r);
    ctx2.arcTo(x, y + h, x, y, r);
    ctx2.arcTo(x, y, x + w, y, r);
    ctx2.closePath();
  }

  function drawHud() {
    const s = game.state;
    const m = game.mission;
    const w = game.viewW;
    const h = game.viewH;
    const headingDeg = ((s.heading * 180) / Math.PI % 360 + 360) % 360;
    const agl = altitudeAgl(s);
    drawCompass(ctx, w, headingDeg);
    drawSpeedTape(ctx, h, s.speed);
    drawAltitudeTape(ctx, w, h, s.y, agl);
    if (game.view === 'cockpit') {
      drawCockpitPanel(ctx, w, h, s, agl, headingDeg);
    } else {
      drawAttitude(ctx, w, h, s.pitch, s.roll);
      drawFlightPathMarker(ctx, game.cam, s);
    }
    drawEngineCluster(ctx, w, h, s);
    const extra =
      m.id === 'supply'
        ? `Crates left ${m.dropsLeft} · delivered ${m.zones.filter((z) => z.done).length}/${m.zones.length}`
        : m.id === 'rings'
          ? `Next ring ${Math.min(m.nextRing + 1, m.rings.length)} of ${m.rings.length}`
          : `Gear ${s.gearDown ? 'DOWN' : 'UP — press G'}`;
    drawMissionPanel(ctx, w, objectiveText(m, s), s.time, m.score, extra);
    if (s.speed < 32 && !s.crashed) drawStallWarning(ctx, w, s.time);
    if (s.message && s.time < s.messageUntil) {
      drawCentreMessage(ctx, w, h, s.message, '');
    }
  }

  function drawOver() {
    const w = game.viewW;
    const h = game.viewH;
    ctx.fillStyle = 'rgba(8, 16, 26, 0.55)';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 52px system-ui, sans-serif';
    ctx.fillText(game.overTitle, w / 2, h / 2 - 40);
    ctx.fillStyle = PALETTE.hud;
    ctx.font = '600 18px system-ui, sans-serif';
    game.overLines.forEach((line, i) => {
      ctx.fillText(line, w / 2, h / 2 + 4 + i * 28);
    });
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText('R — fly again · Enter — back to the menu', w / 2, h / 2 + 90);
    ctx.restore();
  }

  function drawPaused() {
    drawCentreMessage(ctx, game.viewW, game.viewH, 'PAUSED', 'Press P to keep flying');
  }

  function frame(now) {
    const dt = 1 / 60;
    game.time += dt;
    handleActions();
    if (game.screen === 'flying') {
      step(dt);
    }
    // Draw.
    ctx.clearRect(0, 0, game.viewW, game.viewH);
    if (game.screen === 'menu') {
      drawMenu();
    } else if (game.state) {
      game.cam = drawScene(ctx, game.state, game.mission, game.view, game.state.time, scenery);
      if (game.screen === 'flying' || game.screen === 'paused') drawHud();
      if (game.screen === 'paused') drawPaused();
      if (game.screen === 'over') drawOver();
    }
    input.endFrame();
    requestAnimationFrame(frame);
    void now;
  }

  // Shot mode: jump straight into the staged scene.
  if (game.shot) {
    const shot = game.shot;
    if (shot.view === 'menu') {
      game.screen = 'menu';
    } else {
      const applied = applyShot(game, shot);
      game.view = applied.view;
    }
  }

  // --- Touch support for the web trial build -------------------------
  // Tap a mission card (or the end screen) to start; drag on the canvas
  // to steer via the input's dedicated touch channel (gentler tuning
  // below), centred again when the finger lifts.
  window.__skyGame = game;
  window.__skyInput = input;
  canvas.addEventListener('pointerdown', (e) => {
    if (game.screen === 'menu') {
      const layout = menuLayout(game.viewW, game.viewH);
      for (let i = 0; i < layout.cards.length; i++) {
        const c = layout.cards[i];
        if (e.clientX >= c.x && e.clientX <= c.x + c.w && e.clientY >= c.y && e.clientY <= c.y + c.h) {
          input.pressed.delete('action');
          game.startMission(i);
          return;
        }
      }
    } else if (game.screen === 'over') {
      input.pressed.delete('action');
      game.startMission(game.missionIndex);
    }
  });
  // --- Touch steering ----------------------------------------------
  // Sensitivity sits midway between the original mapping (full
  // deflection after a ~90 px drag, which flipped the plane on a light
  // swipe) and the over-damped pass that followed it (~280 px range,
  // 14 px deadzone, 1.4-power curve — too sluggish to follow the
  // finger). Now the drag runs over ~160 px, the first 6 px are a
  // deadzone, and a 1.2-power response curve gives mid-size drags
  // clear authority while small drags stay a gentle nudge. The targets
  // are still capped below full stick (roll 0.78, pitch 0.70), which
  // caps the pitch/roll rates a touch drag can command; stick() then
  // smooths and slew-limits the result, so a light drag can never flip
  // the plane. Sign convention: drag toward where you want the plane
  // to go — drag up = climb, drag down = descend, drag left = bank
  // left, drag right = bank right.
  const TOUCH_RANGE = 160; // px of drag for full deflection
  const TOUCH_DEAD = 6; // px deadzone around the touch-down point
  const TOUCH_MAX_ROLL = 0.78;
  const TOUCH_MAX_PITCH = 0.7;
  function shapeTouchDrag(px) {
    const a = Math.abs(px);
    if (a <= TOUCH_DEAD) return 0;
    const n = Math.min(1, (a - TOUCH_DEAD) / (TOUCH_RANGE - TOUCH_DEAD));
    return Math.sign(px) * Math.pow(n, 1.2);
  }
  let joyId = null;
  let joyOX = 0;
  let joyOY = 0;
  canvas.addEventListener('touchstart', (e) => {
    if (game.screen !== 'flying') return;
    const t = e.changedTouches[0];
    joyId = t.identifier;
    joyOX = t.clientX;
    joyOY = t.clientY;
    input.touchDown = true;
    input.touchActive = true;
    input.touchTargetRoll = 0;
    input.touchTargetPitch = 0;
    input.touchRoll = 0;
    input.touchPitch = 0;
    e.preventDefault();
  }, { passive: false });
  canvas.addEventListener('touchmove', (e) => {
    if (joyId === null) return;
    for (const t of e.changedTouches) {
      if (t.identifier !== joyId) continue;
      const dx = t.clientX - joyOX;
      const dy = t.clientY - joyOY;
      // Signs make the plane follow the finger: dx grows to the right,
      // so a rightward drag banks right (+roll turns right); clientY
      // grows downward, so pitch negates dy — an upward drag (dy < 0)
      // climbs (+pitch is nose-up) and a downward drag descends.
      input.touchTargetRoll = shapeTouchDrag(dx) * TOUCH_MAX_ROLL;
      input.touchTargetPitch = -shapeTouchDrag(dy) * TOUCH_MAX_PITCH;
    }
    e.preventDefault();
  }, { passive: false });
  const joyEnd = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === joyId) {
        joyId = null;
        // Targets back to centre; stick() glides the smoothed values
        // home and then disengages the touch channel on its own.
        input.touchDown = false;
        input.touchTargetRoll = 0;
        input.touchTargetPitch = 0;
      }
    }
  };
  canvas.addEventListener('touchend', joyEnd);
  canvas.addEventListener('touchcancel', joyEnd);

  requestAnimationFrame(frame);
  return game;
}

function boot() {
  const canvas = document.getElementById('game');
  return createGame(canvas);
}

boot();


// Sky Courier — the HUD: every instrument is drawn on the canvas.
// One job: make the state readable at a glance — speed and altitude tapes,
// a compass strip, an artificial horizon, throttle/fuel/damage gauges and
// the mission line — plus the cockpit dashboard in cockpit view.

import { PALETTE } from './config.js';
import { clamp } from './random.js';

function fmt(n) {
  return String(Math.round(n));
}

function headingLabel(deg) {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

// Compass strip across the top: ticks every 15 deg, labels every 45.
export function drawCompass(ctx, w, headingDeg) {
  const y = 26;
  const pxPerDeg = 4.2;
  ctx.save();
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(0, 0, w, 44);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.beginPath();
  ctx.moveTo(0, 44.5);
  ctx.lineTo(w, 44.5);
  ctx.stroke();
  ctx.fillStyle = PALETTE.hud;
  ctx.strokeStyle = PALETTE.hudDim;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 13px system-ui, sans-serif';
  const centre = w / 2;
  for (let d = -60; d <= 60; d += 5) {
    let deg = Math.round(headingDeg + d);
    deg = ((deg % 360) + 360) % 360;
    const x = centre + d * pxPerDeg;
    if (x < 8 || x > w - 8) continue;
    const major = deg % 45 === 0;
    const mid = deg % 15 === 0;
    ctx.beginPath();
    ctx.moveTo(x, y - (major ? 12 : mid ? 8 : 4));
    ctx.lineTo(x, y + 2);
    ctx.stroke();
    if (major) ctx.fillText(headingLabel(deg), x, y + 13);
  }
  // Centre caret + digital heading.
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.beginPath();
  ctx.moveTo(centre - 7, 4);
  ctx.lineTo(centre + 7, 4);
  ctx.lineTo(centre, 13);
  ctx.closePath();
  ctx.fill();
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText(`${String(Math.round(headingDeg)).padStart(3, '0')}°`, centre, 33);
  ctx.restore();
}

// Left tape: airspeed in m/s (and knots underneath).
export function drawSpeedTape(ctx, h, speed) {
  const x = 14;
  const top = 70;
  const bottom = h - 130;
  const mid = (top + bottom) / 2;
  const pxPerUnit = 3.2;
  ctx.save();
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x - 6, top - 8, 74, bottom - top + 16, 8);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.fillText('AIRSPEED · KT', x, top - 22);
  ctx.fillStyle = PALETTE.hud;
  ctx.font = '600 12px system-ui, sans-serif';
  for (let v = Math.floor((speed - 40) / 10) * 10; v <= speed + 40; v += 10) {
    if (v < 0) continue;
    const y = mid - (v - speed) * pxPerUnit;
    if (y < top || y > bottom) continue;
    ctx.strokeStyle = PALETTE.hudDim;
    ctx.beginPath();
    ctx.moveTo(x + 34, y);
    ctx.lineTo(x + 44, y);
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillText(String(v), x + 2, y);
  }
  // Current value box.
  ctx.fillStyle = '#12344d';
  roundRect(ctx, x - 2, mid - 15, 62, 30, 5);
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudAmber;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(fmt(speed), x + 29, mid + 1);
  ctx.restore();
}

// Right tape: altitude above sea level, with AGL underneath.
export function drawAltitudeTape(ctx, w, h, altMsl, agl) {
  const x = w - 82;
  const top = 70;
  const bottom = h - 130;
  const mid = (top + bottom) / 2;
  const pxPerUnit = 0.55;
  ctx.save();
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x - 6, top - 8, 74, bottom - top + 16, 8);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('ALTITUDE', x, top - 22);
  ctx.fillStyle = PALETTE.hud;
  ctx.font = '600 12px system-ui, sans-serif';
  for (let v = Math.floor((altMsl - 160) / 40) * 40; v <= altMsl + 160; v += 40) {
    if (v < 0) continue;
    const y = mid - (v - altMsl) * pxPerUnit;
    if (y < top || y > bottom) continue;
    ctx.strokeStyle = PALETTE.hudDim;
    ctx.beginPath();
    ctx.moveTo(x + 34, y);
    ctx.lineTo(x + 44, y);
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillText(String(v), x + 2, y);
  }
  ctx.fillStyle = '#12344d';
  roundRect(ctx, x - 2, mid - 22, 62, 44, 5);
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudAmber;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(fmt(altMsl), x + 29, mid - 3);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.fillText(`AGL ${fmt(agl)}m`, x + 29, mid + 14);
  ctx.restore();
}

// Artificial horizon: a small round attitude indicator, bottom centre.
export function drawAttitude(ctx, w, h, pitch, roll) {
  const cx = w / 2;
  const cy = h - 78;
  const r = 52;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-roll);
  const pitchPx = clamp(pitch, -0.6, 0.6) * 130;
  // Sky half / ground half, shifted by pitch.
  ctx.fillStyle = '#3f7fc0';
  ctx.fillRect(-r - 4, -r - 4 - pitchPx, r * 2 + 8, r + 4 + pitchPx);
  ctx.fillStyle = '#7a5a38';
  ctx.fillRect(-r - 4, pitchPx, r * 2 + 8, r + 4 - pitchPx + 8);
  // Horizon line + pitch ladder.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r, -pitchPx);
  ctx.lineTo(r, -pitchPx);
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const deg of [-20, -10, 10, 20]) {
    const y = -pitchPx - (deg * Math.PI / 180) * 130;
    if (Math.abs(y) > r - 6) continue;
    ctx.beginPath();
    ctx.moveTo(-16, y);
    ctx.lineTo(16, y);
    ctx.stroke();
  }
  ctx.restore();
  // Fixed wings + bank pointer.
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = PALETTE.hudAmber;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-r + 6, 0);
  ctx.lineTo(-14, 0);
  ctx.moveTo(14, 0);
  ctx.lineTo(r - 6, 0);
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.beginPath();
  ctx.moveTo(0, -r + 2);
  ctx.lineTo(-5, -r + 10);
  ctx.lineTo(5, -r + 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // Ring + label.
  ctx.save();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', cx, cy + r + 12);
  ctx.restore();
}

// Bottom-left cluster: throttle, fuel, damage, gear.
export function drawEngineCluster(ctx, w, h, s) {
  const x = 16;
  const y = h - 118;
  ctx.save();
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x - 6, y - 8, 208, 108, 8);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  gauge(ctx, x + 8, y + 12, 180, 'THROTTLE', s.throttle, PALETTE.hudAmber);
  gauge(ctx, x + 8, y + 40, 180, 'FUEL', s.fuel / 100, s.fuel < 25 ? PALETTE.hudRed : PALETTE.hudGreen);
  gauge(ctx, x + 8, y + 68, 180, 'DAMAGE', s.damage / 100, PALETTE.hudRed);
  ctx.fillStyle = PALETTE.hud;
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText(`GEAR ${s.gearDown ? 'DOWN' : 'UP'}  ·  FLAPS —  ·  ${s.speed < 32 ? 'STALL!' : ''}`, x + 8, y + 92);
  ctx.restore();
}

function gauge(ctx, x, y, width, label, frac, color) {
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillText(label, x, y);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  roundRect(ctx, x + 74, y - 6, width - 74, 12, 6);
  ctx.fill();
  ctx.fillStyle = color;
  const wFill = (width - 74) * clamp(frac, 0, 1);
  if (wFill > 0.5) {
    roundRect(ctx, x + 74, y - 6, wFill, 12, 6);
    ctx.fill();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Top-right: mission objective (wrapped to two lines), timer, score.
export function drawMissionPanel(ctx, w, objective, time, score, extra) {
  const x = w - 300;
  const lines = wrapLines(ctx, objective, 272);
  const panelH = 62 + lines.length * 18 + (extra ? 20 : 0);
  ctx.save();
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x - 8, 54, 292, panelH, 8);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.font = '700 13px system-ui, sans-serif';
  lines.forEach((line, i) => ctx.fillText(line, x, 72 + i * 18));
  ctx.fillStyle = PALETTE.hud;
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText(`TIME ${time.toFixed(1)}s    SCORE ${score}`, x, 72 + lines.length * 18);
  if (extra) {
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillText(extra, x, 92 + lines.length * 18);
  }
  ctx.restore();
}

function wrapLines(ctx, text, maxWidth) {
  ctx.font = '700 13px system-ui, sans-serif';
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 2);
}

// Centre flash message (ring scored, warnings, results).
export function drawCentreMessage(ctx, w, h, text, subtext) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(10, 18, 28, 0.55)';
  const tw = ctx.measureText(text).width;
  ctx.font = '700 26px system-ui, sans-serif';
  const width = Math.max(ctx.measureText(text).width, subtext ? ctx.measureText(subtext).width : 0) + 48;
  void tw;
  roundRect(ctx, w / 2 - width / 2, h * 0.3 - 34, width, subtext ? 92 : 62, 10);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, w / 2, h * 0.3 - (subtext ? 12 : 0));
  if (subtext) {
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText(subtext, w / 2, h * 0.3 + 22);
  }
  ctx.restore();
}

// Stall warning, flashing red at the top centre.
export function drawStallWarning(ctx, w, time) {
  if (Math.floor(time * 4) % 2 === 0) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudRed;
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillText('⚠ STALL — NOSE DOWN, FULL THROTTLE', w / 2, 62);
  ctx.restore();
}

// Cockpit view: a lit dashboard along the bottom with round dials.
export function drawCockpitPanel(ctx, w, h, s, agl, headingDeg) {
  ctx.save();
  // Panel body.
  const grad = ctx.createLinearGradient(0, h - 150, 0, h);
  grad.addColorStop(0, '#1c2733');
  grad.addColorStop(1, '#0a121c');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, h - 118);
  ctx.quadraticCurveTo(w / 2, h - 158, w, h - 118);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Canopy struts.
  ctx.strokeStyle = 'rgba(8, 14, 22, 0.9)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w * 0.18, h - 118);
  ctx.moveTo(w, 0);
  ctx.lineTo(w * 0.82, h - 118);
  ctx.stroke();
  // Round dials: airspeed, altimeter, compass.
  dial(ctx, w * 0.24, h - 62, 44, s.speed, 0, 140, 'AIRSPEED', 'm/s');
  dial(ctx, w * 0.5, h - 62, 44, s.y, 0, 600, 'ALTITUDE', 'm');
  dial(ctx, w * 0.76, h - 62, 44, headingDeg, 0, 360, 'HEADING', '°');
  // Small readouts between the dials.
  ctx.fillStyle = PALETTE.hudGreen;
  ctx.font = '700 15px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`AGL ${Math.round(agl)}m`, w * 0.37, h - 58);
  ctx.fillText(`FUEL ${Math.round(s.fuel)}%`, w * 0.63, h - 58);
  ctx.restore();
}

function dial(ctx, cx, cy, r, value, min, max, label, unit) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#0d1620';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(234, 246, 255, 0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Tick marks.
  ctx.strokeStyle = 'rgba(234, 246, 255, 0.6)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 10; i++) {
    const a = (-210 + i * 30) * (Math.PI / 180);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (r - 8), Math.sin(a) * (r - 8));
    ctx.lineTo(Math.cos(a) * (r - 2), Math.sin(a) * (r - 2));
    ctx.stroke();
  }
  // Needle.
  const frac = clamp((value - min) / (max - min), 0, 1);
  const ang = (-210 + frac * 300) * (Math.PI / 180);
  ctx.strokeStyle = PALETTE.hudAmber;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(ang) * (r - 10), Math.sin(ang) * (r - 10));
  ctx.stroke();
  // Digital value + label, lit.
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(value)), 0, 6);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '600 9px system-ui, sans-serif';
  ctx.fillText(`${label} ${unit}`, 0, r + 13);
  ctx.restore();
}

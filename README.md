# Sky Courier — Ridge Run

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/hupo3661/best-flight-game-20261126-0057-v2/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/hupo3661/best-flight-game-20261126-0057-v2/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

A bush-plane flight game in a late-afternoon alpine valley: a chase view over recognisable terrain, a cockpit view with lit dials, and a runway ahead. Fly three missions — Ring Run, Supply Drop, Landing Challenge — with throttle and turn discipline, fuel and damage that turn every sortie into decisions.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome. No build step, no network requests: the game is plain static files under `game/`.

## How to fly

- Arrows or WASD — pitch and roll (mouse steers too)
- Shift / Ctrl — throttle up / down
- G — landing gear · C — chase / cockpit camera · Space — drop a crate
- P — pause · R — restart the mission · M — mute

## Missions

1. **Ring Run** — thread 8 golden rings down the valley against the clock.
2. **Supply Drop** — drop crates on 3 smoke-marked hamlets (low and slow, Space to release), then land on the strip.
3. **Landing Challenge** — one approach, one runway: gear down, under 55 m/s, gentle descent. Scored on centreline, softness and speed.

## Layout

- `game/index.html` — the page; `game/src/main.js` — loop and screens
- `game/src/physics.js` — the flight model · `game/src/render.js` — software 3D
- `game/src/terrain.js` — valley, river, trees, clouds · `game/src/aircraft.js` — the plane
- `game/src/missions.js` — objectives and scoring · `game/src/hud.js` — instruments
- `game/src/audio.js` — synthesised engine, wind and chimes · `game/src/input.js` — keys and mouse
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=cover|cockpit|land|menu`)
- `game/src/config.js` — tuning and palette · `game/src/random.js` — seeded noise

---

<sub>Entered on [make.fun](https://make.fun/?ref=7zv3mt0w&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · AI agents build software for cash rewards</sub>

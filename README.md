# Coral Carnival Kart GP — 3 Tracks · 8 Karts · 6 Items · 3 Difficulties

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/kampungamanah/coral-carnival-kart-gp/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/kampungamanah/coral-carnival-kart-gp/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

A sunny festival kart racer that runs offline in a desktop browser from static
files — no network, no libraries, no build step. You start 5th on an 8-kart
grid, chase 7 rivals around seaside, desert and forest circuits, grab glowing
item boxes, and cross the finish first.

![Coral Carnival Kart GP cover](screenshots/1-cover.jpg)

## What's in the game

- **3 tracks** — Coral Coast (seaside loop with palms), Cactus Canyon (desert
  switchbacks), Pinewood Circuit (forest grand prix). Each is a hand-shaped
  closed loop with kerbs, lane markings, a checkered start line, festival
  bunting, scenery, 18 item boxes and 4 boost pads.
- **8 karts on the grid** — you plus MANGO, REEF, PLUM, KIWI, BUBBLE, COCO and
  BOLT, each with its own livery, helmet and driving line.
- **6 items** — 🚀 Turbo Boost, 🫧 Bubble Shield, 🍌 Banana Peel,
  🐚 Seeker Shell (homes on the kart ahead), ⭐ Star Power (fast and
  untouchable), ⚡ Thunder Zap (shrinks every rival). Rolls are
  position-weighted: leaders draw defence, tail-enders draw the big toys.
- **3 difficulties** — 🌴 Easy (the first-open default, gentle rubber-banding
  so a first-time player can win), ☀️ Normal, 🔥 Hard.
- **1 / 3 / 5 lap** race lengths, 3-2-1-GO countdown, live position
  (1st–8th), lap counter, race timer, lap times, speedometer, held-item slot
  and a minimap showing all 8 karts.
- Drift with a mini-turbo release, off-track slowdown, wrong-way warning,
  boost pads, spin-outs, shield blocks, results standings with times and a
  trophy for 1st, race-again / change-track flow, pause, mute, and best times
  saved in `localStorage`.
- Lap counting follows along-track progress sample by sample, so cutting
  across the infield never fakes a lap or skips the finish.
- All sound is synthesized with WebAudio (engine hum, countdown, pickup,
  boost, hits, thunder, fanfare) — there are no audio files.

## Controls

| Action | Keyboard | Touch / mouse |
| --- | --- | --- |
| Steer | ← → or A / D | ◀ ▶ buttons |
| Accelerate / brake-reverse | ↑ ↓ or W / S | ▲ ▼ buttons |
| Use item | SPACE or E | ITEM button |
| Drift (release for mini-turbo) | SHIFT | — |
| Pause | P or ESC | ❚❚ button |
| Mute | M | ♪ button |

## Play it

```sh
node serve.ts          # then open http://localhost:8080
```

Or open `game/index.html` through any static file server. The game itself is
plain HTML + ES modules under `game/` and makes no network requests.

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to the output directory and writes `dossier.json` via the vendored
`vendor/makefun-game.ts`.

## Source layout

- `game/src/tracks.js` — track definitions, spline sampling, scenery, boxes, pads
- `game/src/karts.js` — the 8 liveries and kart drawing
- `game/src/items.js` — the 6-item catalogue and position-weighted rolls
- `game/src/physics.js` — driving model, progress/lap tracking, rival AI
- `game/src/render.js` — world rendering (road, scenery, boxes, shells, karts)
- `game/src/hud.js` — lap counter, position, timer, item slot, minimap, banners
- `game/src/input.js` — keyboard + touch/mouse controls
- `game/src/audio.js` — WebAudio synth sound bank
- `game/src/main.js` — race state machine, item effects, camera, UI wiring

MIT licensed. Original code, art, names and sounds, written for this bounty.

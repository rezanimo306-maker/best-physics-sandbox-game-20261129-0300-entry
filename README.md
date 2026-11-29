# GRAVITY FORGE — Physics Sandbox

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![make.fun · best-physics-sandbox-game-20261129-0300 rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/rezanimo306-maker/best-physics-sandbox-game-20261129-0300-entry/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![make.fun · best-physics-sandbox-game-20261129-0300 reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/rezanimo306-maker/best-physics-sandbox-game-20261129-0300-entry/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

A build-anything 2D physics sandbox that runs in the browser. Spawn boxes,
planks, wheels, balloons and bombs; pin and spring them together into towers,
bridges, catapults and self-driving cars; then crank the gravity, add wind,
and blow it all up. The rigid-body engine is written from scratch in vanilla
JavaScript + Canvas — no libraries, no network requests.

## How to play

Open `game/index.html` in a desktop browser (serve the folder with any static
file server, e.g. `python3 -m http.server`). The world starts with a tower,
dominoes and a car so there is something to knock over immediately.

- **Drag tool** — grab any part with a spring and fling it.
- **Spawn tools** — click (or hold and paint) to drop Boxes, Circles, Planks,
  Wheels, Balloons (they float up!) and Bombs (they explode on hard impacts,
  or click one with the Detonate tool).
- **Pin / Spring tools** — click two parts (or a part and empty space) to join
  them with a rigid pin or a stretchy spring. Build a bridge, hang a wrecking
  ball, chain a trailer to a car.
- **Freeze** — toggle a part static so it becomes a wall or anchor.
- **Erase** — remove parts. **Presets** drop in a ready-made Tower, suspension
  Bridge, Catapult, motorised Car or a row of Dominoes.
- **Gravity slider** from -2× (things fall up) to 2×, plus a **Wind** slider,
  **Pause**, **Slow-mo** and **Clear**.

## Challenges

On top of the free sandbox there are three scored challenges (toolbar
**🏆 Challenges** panel). Your total **Score** and **Stars** are always in
the HUD, and a **CHALLENGE COMPLETE** banner pops when you finish one:

- **🗼 Tower Height** — stack anything as high as you can. Dashed lines mark
  the star heights: ★ at 200px, 300px and the 400px target line. The HUD
  shows your best height (`Tower 320/400px`); score = best height in px.
- **💣 Demolition** — a fresh tower (and a bomb) drops in; blow it apart.
  Score = % of the tower's parts toppled or flung far (`Demolition 68%`),
  stars at 50% / 75% / 90%.
- **🎯 Catapult Target** — a catapult drops in on the left and a target zone
  lights up on the right. Launch the rock (drag the arm back and let go) and
  land it in the zone for **+100** and 3 stars.

Stars add up across all three challenges (9 total). Challenge mode is
optional — ignore it and the sandbox works exactly as before.

## Controls

| Input | Action |
|---|---|
| Mouse drag | Grab, move and throw parts (spring) |
| Mouse wheel over a part | Spin it |
| Space | Pause / play |
| S | Slow motion |
| C | Clear the world |
| 1–6 | Spawn Box / Circle / Plank / Wheel / Balloon / Bomb |
| D / E / P / F / B | Drag / Erase / Pin / Freeze / Bomb tools |
| Delete | Erase the hovered part |
| Esc | Cancel a pending joint |

## Under the hood

- `game/src/physics.js` — custom rigid-body engine: circles + oriented boxes,
  SAT collision with face clipping, sequential-impulse solver with friction
  and restitution, pin/spring/rope joints, sleeping bodies, fixed 120 Hz
  timestep. Stable with ~200 bodies at 60 fps.
- `game/src/world.js` — materials (wood, metal, rubber, stone, balloon, bomb),
  spawn helpers, the five build presets and the staged screenshot scenes.
- `game/src/challenges.js` — Challenge mode scoring: `scoreTowerHeight`,
  `scoreDemolition`, `checkTargetHit`, `awardStars` and the HUD/banner state.
- `game/src/render.js` — gradient sky, parallax hills, soft shadows, particles,
  screen shake, material-styled drawing.
- `game/src/input.js` — tools, mouse spring, toolbar.
- `game/src/audio.js` — WebAudio synth thuds, pops and booms (no audio files).
- `game/src/main.js` — boot, fixed-step loop, wheel motors, HUD, and the
  deterministic `?shot=cover|collapse|build|result&seed=1` capture mode.

## License

MIT — see `LICENSE`.

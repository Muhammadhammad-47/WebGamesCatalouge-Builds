# Bounce Hero

A physics platformer: roll a brave red ball through 4 worlds and 20 levels, stomp monster cubes, beat 4 bosses, and find 3 hidden stars in every level.
The name, characters and art are original and drawn in code. Physics uses Matter.js.

## Run it

The game uses ES modules, so it needs a local web server; opening `index.html` directly from disk will not work.

```
npx serve .
# or
python3 -m http.server 8140
```

Then open the address it prints, for example http://localhost:8140.

## Controls

| Action | Keys |
|---|---|
| Roll | ← → or A / D |
| Jump | ↑, W, Space or Enter (hold for a higher jump) |
| Restart level | R |
| Pause | Esc or P |

Phones and tablets get on-screen buttons. Gamepads work too: stick or D-pad to roll, A to jump, Start to pause.

## Project layout

```
index.html          page and UI screens
assets/style.css    UI styles
src/main.js         entry point
src/game.js         state machine, camera, rendering, particles, input
src/level.js        builds a level from map data and runs its physics (deterministic, with snapshot/restore)
src/levels-data.js  the 20 levels as ASCII maps (legend at the top of the file)
src/objects.js      boxes, crates, trampolines, conveyors, moving / falling platforms, seesaws, swings,
                    buttons + doors, spikes, saws, lasers, falling blocks, pickups
src/enemies.js      monster cubes and bosses
src/player.js       the ball: controls, face expressions, skins
src/ui.js           menus, HUD, shop, level select
src/audio.js        sound effects and music (Web Audio, no files)
src/storage.js      save data (localStorage)
src/config.js       gravity, speeds, jump force, friction, colours, worlds
tools/make-levels.py  optional helper that writes levels-data.js
tools/test-levels.js  plays every level headlessly and checks it can be finished with all 3 stars
```

## Adding levels

Add an entry to `LEVELS` in `src/levels-data.js` (or to `tools/make-levels.py` and run it). Every 5 levels make a world; level 5 of each world is a boss level (`boss: true`). Each level needs exactly 3 `*` stars, a `P` start and a `Z` flag.

Check the new level with the tester (needs `playwright-core` and a local Chrome):

```
python3 -m http.server 8140 &
node tools/test-levels.js 21
```

# Frostlight Lake

Play it online: https://aeormen-labs.github.io/frostlight-lake/ (every push to `main` publishes the new version).

A 3D ice skating game for the browser. It is Christmas Eve, a storm has scattered the village's presents, and the great tree on the frozen lake has gone dark. Collect the presents, bring them to the tree and light it before midnight.

Look for the glass bridge and the ice tunnel: both lead to a second, smaller lake with more presents. Snowmen, logs, ice crystals, rolling snowballs and penguins all knock a present off your sled. Low things (logs, snowdrifts, penguins) can be jumped. Skate cleanly to build flow and go faster.

Built with Three.js and plain JavaScript modules. Every model, texture and sound is made in code, so there are no asset files.

## Run it

```
npm install
npm run dev
```

Then open http://localhost:5199. To make a version you can host anywhere:

```
npm run build
```

Upload the `dist` folder to any static host. Opening `dist/index.html` directly from disk will not work, because browsers block module scripts there. Use `npm run preview` to try the build locally.

## Controls

| Action | Keyboard | Touch | Gamepad |
| --- | --- | --- | --- |
| Skate | W or Up | Stick up | Left stick up |
| Turn | A and D, or Left and Right | Stick sideways | Left stick |
| Brake | S or Down | Stick down | Left stick down |
| Jump | Space | Jump | A |
| Spin (in the air, twice for a double) | E | Trick | X |
| Land backwards | Hold brake in the air | Stick down | Left stick down |
| Boost (when the Spirit meter is full) | Shift | Boost | Right trigger |
| Pause | Esc | Pause button | Start |

Keys can be changed in Settings.

## Change how it feels

Everything worth tuning is in `src/config.js`: skating speed, flow, grip and jump, the second lake, bridge and tunnel, points, clock times, star targets, number of obstacles, camera distance, outfit unlocks and the colours of each time of day.

| File | What it holds |
| --- | --- |
| `src/main.js` | Game flow, scoring, cameras |
| `src/player.js` | Skating physics, jumps, tricks, sled |
| `src/world.js` | Lake, mountains, village, tree, sky, snow |
| `src/util.js` | Shape of the land, bridge and tunnel heights, route finding |
| `src/items.js` | Presents, pickups, obstacles |
| `src/actors.js` | Skaters, dog, deer, penguins, Santa |
| `src/characters.js` | Character and animal models |
| `src/audio.js` | Music and sound effects |
| `src/ui.js` | Menus and on-screen display |

## Test it quickly

With the dev server running, open the browser console and paste:

```js
const { run } = await import('/dev/autopilot.js'); run(0)
```

An autopilot plays the level in a few seconds and prints the result. Levels are 0 to 3; `run(2, { tricks: true })` also does jumps and spins. It saves scores like a normal game. `dev/views.js` has a check that every obstacle really is solid.

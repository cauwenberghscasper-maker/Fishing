# State, 25 Dec 2026, evening

**0.4.3** (Casper, 26 Dec 00:22: cannot take the line back, glitchy shadows, fish in buildings, too much letting go, reward for a perfect hold):
- Line back in: hold 0.45 s while waiting, or touch the walking stick (`cast.retrieve`, `controls.js` walkOn).
- Fish: turning has inertia, one kept decision at an obstacle (`fishAgents.js` advance/avoid), schools swim in formation, no more skipping (it flashed 3D models). `obstacles.js` maps everything near the surface; `fishSystem.sea` is the island as fish know it. Sea holds 64 fish (was 110). Measured: 49 of 110 fish shook, now 0; 0.03% of the time inside something on a full island.
- Fight: long pull, short breath. `zone` and `hold` per link in `predation.json`; runs about half as often. `fight.holdMult` x1 to x2 for the haul (kind `hold`, "Perfect pull"). Odds simulation about as before; gear prices x1.6 to keep the money pace.
- Fixed from 0.4.2: near the island 7% of long chains ended at 4 (now about 2%).
- Not tested on a real phone.

## Before: 0.4.2

**0.4.2** (Casper, 25 Dec 22:34: big monsters far away, walking back, keep the swipe throw, explain at first load):
- `src/fishing/offshore.js`: monsters swim 20 m or more from land and take a bait from 16 m out; sharks and other big ones 16 and 12. Near the island no hunter, tease or giant is that big.
- Three monsters always cruise far out (own places in `fishAgents.js` maintainPopulation). A new player sees one once: "Monsters live far out".
- Walking stick bottom right (`howto.js`, `input.grab`), dragging on land walks too, a press on water throws.
- First load: a hand shows "Slide, let go to throw", after the first catch "Drag to walk". Saved in `profile.howto`.
- Simulation: money pace unchanged. Not tested on a real phone.

## Before: 0.4.1

**0.4.1** uploaded, not public. Playgama archive cmy393wif1j85id0hhwvn33hi (build check passed), Wavedash private build mn76jkba8mchs0zj3kbrj72t7h8mskdn. All after Casper played 0.4.0:
- Throwing: press the water, slide, let go (`cast.beginAim(x, y, g)`). A tap throws there too.
- Tricks sit in a small panel (`minigames.js` panelOf) and come less often: `chance` per tier in `tricks.json`.
- Money: chain x2/4/10/30, monster x5, trophy +0.25, higher prices. Simulation: rods at 0.5/2.6/7.2/12.3/18.3 min, first New Tide 22 min.
- "Too strong! You need a better rod": `economy.rodNeeded` (5 hauls with rod 2 or later), `ui/screens/rod-card.js`.
- Picture: 1.75x on phones (was 1.3) with FXAA. No MSAA: it does not fit the two-pass water. Real phone speed not measured.
- Fish pictures load early and are tried again. The missing fifth fish was never reproduced; this is the likely cause, not a proven one.

## Before: 0.4.0

**0.4.0** uploaded, not public. Playgama archive cmy35eqvb0lz7hh0hq1ogysko, Wavedash private build mn7a7tev05pmdgkr4r2sk0dw3s8mr11p.
- No reel button: hold anywhere, a ring round the thumb shows the tension (`controls.js` thumb, `tricksDraw.js` ring). Strength bar over the fish.
- Every kind of fish has its own trick: `public/data/tricks.json` (which), `tricks.js` (13 games), `minigames.js` (when, win, lose), `tricksDraw.js` (looks). Test: `tools/tricks-unit.mjs`, pictures: `tools/tricks-look.mjs`. Winning pays x1.25 / x1.5 (was 1.5 / 2, but they come more often now).
- New heroes: `docs/heroes-2026-12-25.png` (Rookie, Captain, Angler). Style picked by Casper ("Style 1", less AI, painted). Waits for his OK on these pictures. Then: modelled by script in Blender on the existing rig-ready skeleton, no AI mesh, own clips (idle, cast, wait, hook, reel, struggle, let go, haul, cheer, snap).

## Before: 0.3.0

**0.3.0** (working name Bait Chain) uploaded, not public. Playgama: game cmy326jcu0c03hh0hdm9yufsh, archive cmy328x960c8ghh0hc7o6pbn6, build check passed. Wavedash: private build mn71drc2wkqb4nthvj0pscsh9d8mrb8n.
Wavedash uploads: branch `fish-wavedash` of the fragile-flight repo (its key is there): change REF and push. Covers: `store/`, made by `tools/covers.mjs`.
Five testers (first play, screens, money, site rules, speed) on 25 Dec; their majors are fixed in 0.3.0 except the ones below.

## Open, found by the testers
- A fully built island: 479 draw calls (budget 150). `src/world/batcher.js`: one `anim_` node keeps a whole building unmerged.
- 2 MB of audio starts at the first tap; `fight-high` could wait. Ready in 16 s on slow 4G.
- WebGL context loss: empty sea until it comes back. A failed save is silent. Turning the clock repeats daily rewards.
- Leak test was only 11 hauls long: repeat with 30.
- Not tested: real phone, real Bridge and ads, Safari, Firefox.
- Art: the monster-island look (24 Dec pictures) waits for Casper's score. The live look is still the old one.

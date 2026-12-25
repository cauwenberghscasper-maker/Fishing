# State, 25 Dec 2026

**0.3.0** (working name Bait Chain) uploaded, not public. Playgama: game cmy326jcu0c03hh0hdm9yufsh, archive cmy328x960c8ghh0hc7o6pbn6, build check passed. Wavedash: private build mn71drc2wkqb4nthvj0pscsh9d8mrb8n.
Wavedash uploads: branch `fish-wavedash` of the fragile-flight repo (its key is there): change REF and push. Covers: `store/`, made by `tools/covers.mjs`.
Five testers (first play, screens, money, site rules, speed) on 25 Dec; their majors are fixed in 0.3.0 except the ones below.

## Open, found by the testers
- A fully built island: 479 draw calls (budget 150). `src/world/batcher.js`: one `anim_` node keeps a whole building unmerged.
- Coins explode on haul 2 (about 200K after 100 s); four rods at once. First New Tide still comes at about 14 min in the simulation.
- 2 MB of audio starts at the first tap; `fight-high` could wait. Ready in 16 s on slow 4G.
- WebGL context loss: empty sea until it comes back. A failed save is silent. Turning the clock repeats daily rewards.
- Leak test was only 11 hauls long: repeat with 30.
- Not tested: real phone, real Bridge and ads, Safari, Firefox.
- Art: the monster-island look (24 Dec pictures) waits for Casper's score. The live look is still the old one.

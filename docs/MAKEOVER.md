# Makeover, 24 Dec 2026 (overrides older docs where they conflict)

Casper's goal for today: one clean total makeover, better mechanics, ads, live on Playgama and Wavedash. The lead merges.
Phones first (390x844), also landscape and PC. English. Keep the painted chart / brass / driftwood look and the water: they are the game's own face.

## The one idea: THE CHAIN
**Haul your fish in now, or leave it on the hook as bait for something bigger.** Sardine -> mackerel -> tuna -> shark -> sea monster, each one biting onto the last.
It exists as a rare accident in `src/fishing/predation.js` (5%). It becomes the core of every cast.
1. Cast. A bite within 2 to 4 s (the very first cast: under 1.5 s, cannot fail).
2. Hook, short fight: 5 to 9 s for small fish. No waiting, no reading.
3. The fish is beaten. **The choice**, about 3 s, big thumb buttons: `HAUL IN  +12` or `LEAVE IT OUT  x2`. Doing nothing hauls in. A huge shadow is already circling, so the temptation is visible.
4. Left out: the shadow strikes (slow motion, chomp, screen kick), the line now holds both, a harder fight starts. Multiplier x1, x2, x4, x8, x16. Link 5+ can be a sea monster.
5. Line snaps: the whole chain is lost, except a small consolation. One rewarded ad per chain may save it.
6. Hauled in: all fish come out of the water **in each other's jaws, in one line**. That picture is our cover, our clip and our reward screen.
Risk must feel fair: tension is the player's own doing, telegraphed, never a dice roll that ends the chain without warning.

## First minute (measured by tools/firstplay-test.mjs)
No menu, no patch notes, no text wall. Playable within 5 s of loading, first cast by 5 s, first fish by 15 s, first choice and first double by 30 s, first upgrade bought by 60 s, a monster seen (it takes the bait and is far too strong) before 90 s. One hint at a time, shown with a moving hand, not sentences. Buttons appear only when they are useful (first coin + cast; shop after the first haul; build after the first upgrade).

## Contracts
Events (new; everything in docs/INTERFACES.md stays):
| Event | From | Payload |
|---|---|---|
| `chain:choice` | fishing | `{ count, fishId, value, nextMult, nextTier, seconds }` |
| `chain:choice-end` | fishing | `{ left: bool }` |
| `chain:strike` | fishing | `{ count, fishId, mult, monster: bool }` |
| `fish:caught` | fishing | as before, once per fish, plus `chain: { index, count, mult }`. With `chain` set, UI records it but opens NO reveal |
| `chain:haul` | fishing | after those: `{ count, mult, total, fish: [{ fishId, variant, weight, sizeClass, value }] }`, smallest first. UI opens the one reveal, economy pays `total` |
| `chain:lost` | fishing | `{ count, value, fish, canSave }`. Fishing waits, frozen, for the answer when `canSave` |
| `chain:save` / `chain:giveup` | UI | fishing resumes the fight at 50% tension / ends it |
| `reveal:closed` | UI | the player closed the haul reveal |
Money: `value` per fish comes from `state.economy` (existing rules); fishing multiplies the sum by `mult`.
Portal and ads: import only from `src/portal/index.js` (the stub is in place; names never change). Placements:
- rewarded: `save_chain` (line snapped), `double_haul` (reveal), `idle_double` (welcome back), `tide_chest` (free chest, max every 5 min). Button hidden when `canReward()` is false; reward only on `true`; always a clear way to say no.
- full-screen `after_haul`: only after `reveal:closed`, never in the first 3 minutes or first 4 hauls, at least 2 minutes apart. Never during a fight.
Title: only via `GAME_TITLE`.

## Who owns what (edit nothing else; need something elsewhere? put it in your report)
| Agent | Owns |
|---|---|
| fishing | `src/fishing/**`, `public/data/{fish-behaviour,predation,powers,mastery,sea}.json` |
| world | `src/world/**`, `src/vfx/**`, `src/core/{assets,quality,loop,input}.js`, `public/assets/**`, `public/data/variants-look.json` |
| ui | `src/ui/**`, `src/economy/**`, `index.html`, `public/art/**`, `public/fonts/**`, `public/data/{economy,items,art,fish,islands,variants}.json` |
| portal | `src/portal/**`, `src/save/**`, `src/net/**`, `src/main.js`, `vite.config.js`, `package.json`, `public/playgama-bridge-config.json`, `game.launch.json`, `tools/**` except the play tests |
| sound | `src/core/audio.js`, `src/core/haptics.js`, `src/assets/audio/**`, `tools/{firstplay,chain,look}*.mjs` |
`CREDITS.md`: append your own block only. Files stay under 300 lines when you add to them; split instead.

## Rules
- Playgama: no external requests except the Bridge script, everything inside the build, no outside links, no Supabase in the site builds, recorded sound (no synth), a mute button, pause on hidden tab, English.
- Before play: at most 3 MB. Whole build: at most 20 MB. 30 fps on a weak phone.
- No em dashes and no paragraphs in game text. No unlicensed or "free for personal use" assets; every file gets a CREDITS line.
- Never touch `main`, never push, never publish, never create anything on a game site, never spend money.
- The machine has 2 cores and is shared by five agents. Start a browser only as `flock /tmp/browser.lock timeout 120 node ...`, one at a time, never leave one running.
- Say "works" only after you looked at a screenshot or a test result.

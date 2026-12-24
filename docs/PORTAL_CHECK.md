# Playgama rules, checked for this game

Read live on 24 Dec 2026 (Game Requirements, all pages; Bridge SDK required steps; interstitial, rewarded, storage, platform, device, config, analytics pages).
State of the `makeover-portal` branch. **PASS** = tested or read in the code. **FAIL** = breaks the rule today. **LATER** = can only be judged on the merged game, by the owner named.
Proof: `npm run check`, `tools/portal-unit.mjs` (18 cases), `tools/portal-test.mjs` (14 checks in a browser), `tools/wavedash-test.mjs`. All of them use a stand-in for the Bridge script.
**Still to do before an upload:** play the zip in Playgama's own QA tool. The real Bridge script was not part of these tests.

## Where the brief and Playgama disagree
| Brief | Playgama | What the code does |
|---|---|---|
| Full-screen ads at least 2 minutes apart, none in the first 3 minutes | Required step 7: no timers of our own, Bridge decides how often. The game may skip moments, such as the tutorial | No timers. No ad after the first 4 hauls of a visit, none right after a rewarded ad, the rest is Bridge's |
| One rescue ad per chain | 2.2.4: at most once per attempt, never after every failure | Once per chain, and never after two lost chains in a row |

## Bridge required steps
| Step | State | Who / why |
|---|---|---|
| 1 Config in the archive | PASS | `public/playgama-bridge-config.json`, 4 rewarded placements and 1 break |
| 2 Bridge first, nothing loads or shows before it | PASS | first script in `<head>`; page hidden until it answers; game code is loaded after it |
| 3 `platform.language` | PASS | English only, nothing to choose |
| 4 Storage only, one read, few writes | FAIL | ui: `src/ui/screens/news.js` writes localStorage. The save itself passes |
| 5 Pause and sound state | FAIL | portal gives the state (tested); world (`src/world/game.js`) and sound (`src/core/audio.js`), ui (`src/ui/sfx.js`) must listen with `onPlatformState` |
| 6 `game_ready` | PASS | once, after two drawn frames |
| 7 Interstitials at natural pauses | PASS | after `reveal:closed`, wired in `src/portal/wire.js` |
| 8 Hide what is not supported | LATER | ui: every ad button behind `canReward()` |

## 1 Technical
| No. | State | Who / why |
|---|---|---|
| 1.1.1 | PASS | Bridge v2 stable from the CDN, the way the docs recommend |
| 1.1.2 | FAIL | see steps 4 and 5 |
| 1.1.3 | PASS | declare no leaderboard, purchases or multiplayer |
| 1.2.1 to 1.2.3 | PASS | no sign-in |
| 1.2.4 | PASS | only Bridge analytics |
| 1.2.5 | PASS | no outside requests in any test. Supabase is out of the package. One `github.com` address is text in `assets/world/manifest.json` (world: remove it) |
| 1.2.6 | PASS | no links to other sites in the code |
| 1.2.7 | PASS | no address lock |
| 1.3.1 | PASS | 32 MB, limit 300 (our own limit is 20: world, ui) |
| 1.3.2 | PASS | checked by `npm run check` and `npm run pack` |
| 1.3.3 | LATER | lead: memory was not measured; the archive check does it |
| 1.4.1 | LATER | ui |
| 1.4.2 | PASS | no typing in the game |
| 1.4.3 | PASS | both orientations; declare both |
| 1.4.4 | LATER | fishing, ui: real phone |
| 1.4.5 | PASS | no text selection. iOS magnifier: check on an iPhone (ui: add `-webkit-touch-callout: none`) |
| 1.4.6 | PASS | no warnings in the tests |
| 1.4.7 | LATER | ui, fishing: no key names on phones; use `deviceType()` |
| 1.5.1 | LATER | fishing: whole game with the mouse |
| 1.5.2 | FAIL | ui: `src/ui/app.js` closes menus with Escape |
| 1.5.3, 1.5.4 | LATER | ui, fishing: no thumb buttons for moving on a PC; `deviceType()`, not the width |
| 1.5.5 | PASS | the mouse is never captured |
| 1.6.1, 1.6.2, 1.6.4, 1.6.7, 1.6.8 | LATER | ui: 390x844, 844x390, 600x600, 1280x720. `npm run check` makes the four pictures |
| 1.6.3 | PASS | checked in four windows |
| 1.6.5 | LATER | ui: a cross on every window |
| 1.6.6 | LATER | ui, fishing |
| 1.7.1 | LATER | all. No errors at the start; a failed load gives a "Try again" screen |
| 1.7.2 | LATER | fishing: no stuck fight. ui: the 5-hour test |
| 1.7.3 | LATER | lead: tested in Chrome only |
| 1.8.1, 1.8.2 | PASS | no video |

## 2 Ads and money
| No. | State | Who / why |
|---|---|---|
| 2.1.1 | PASS | Bridge only; test ads are not in a site build |
| 2.1.2 | PASS | `after_haul` |
| 2.1.3 | PASS | only after the haul screen is closed. fishing: no new bite in that moment |
| 2.1.4 | LATER | ui: no button right where the ad closes |
| 2.1.5 | PASS | the site's own ads |
| 2.1.6 | FAIL | state is given and tested; world and sound must listen (step 5) |
| 2.1.7 | PASS | failed, silent and missing ads all go on |
| 2.2.1 | LATER | ui: the button says it is an ad and names the reward |
| 2.2.2 | LATER | ui: a clear "no" next to it |
| 2.2.3 | PASS | bonuses, one rescue per chain |
| 2.2.4 | PASS | see above. fishing: ask `canReward('save_chain')` for `canSave`, never twice in one chain |
| 2.2.5 | PASS | only the state `rewarded` counts |
| 2.3.1, 2.3.2 | PASS | no banners |
| 2.4.1 to 2.4.6 | PASS | no payments |
| 2.5.1, 2.5.2 | PASS | coins only, no real value |

## 3 Player experience
| No. | State | Who / why |
|---|---|---|
| 3.1.1, 3.1.2 | PASS | gear, island, fish book; bigger fish are harder |
| 3.1.3 | FAIL | ui: a long "What's new" list covers the first screen today |
| 3.2.1 | FAIL | ui: `news.js` (see step 4) |
| 3.2.2, 3.2.3 | PASS | tested: reload, hidden tab, old saves. Turning the phone and ads do not reload the page |
| 3.3.1 | FAIL | sound: there is no music |
| 3.3.2 | FAIL | sound: `src/core/audio.js`; ui: `src/ui/sfx.js`. Both make tones in code |
| 3.3.3 | LATER | ui: sound switch is only in Settings; put a mute button on the main screen |
| 3.3.4, 3.3.5 | FAIL | sound: listen with `onPlatformState` |
| 3.4.1 to 3.4.4 | PASS | English only, no selector |
| 3.5.1 | FAIL | ui: the title screen says "Fishing"; use `GAME_TITLE`. Page title and form already match |

## 4 Content
| No. | State | Who / why |
|---|---|---|
| 4.1.1 to 4.1.10, 4.1.12 | PASS | nothing of the kind found in the texts; no player texts |
| 4.1.11 | PASS | doubling fish is not betting: no stakes, no chips, no casino look. Keep words like "bet" and "double or nothing" out (ui) |
| 4.2.1, 4.2.3 to 4.2.5 | PASS | `CREDITS.md`; every new file needs its line (all) |
| 4.2.2 | LATER | owner: the search found no copy on Playgama; two other fishing games use caught fish as bait (see the name notes in the report) |
| 4.3.1, 4.3.3 | LATER | lead: AI paintings and scripted models need a visible hand; this is judged by people |
| 4.3.2 | PASS | own icons, no emoji |
| 4.3.4 | FAIL | sound (3.3.1) |
| 4.3.5 | LATER | the chain must be the game and visible in the first minute (fishing) |
| 4.4.1 | PASS | no user data |

## 5 Engines
5.1.1 is for Unity only.

## Partner sites (wishes, not needed for Playgama itself)
- YouTube Playables, GameSnacks: first load under 15 to 30 MB, no outside calls, portrait and landscape: fits.
- Facebook: at most 500 files. The build has 693 (world, ui).
- TikTok: at most 30 MB: fits once the build is under 20 MB.

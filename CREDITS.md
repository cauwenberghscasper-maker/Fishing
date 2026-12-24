# Credits and licences

Every third-party or generated asset in the game is listed here with its source and licence.

## Tools and models
- three.js — MIT
- Qwen-Image (concept art) — Apache-2.0
- TRELLIS.2 (image → 3D) — MIT

## World and character assets
_(Agent D)_
- **KayKit Character Pack: Adventurers 1.0** by Kay Lousberg (www.kaylousberg.com), CC0 1.0. https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0. Base meshes, rig and clips for `fisher_player` (Rogue), `worker_netmender` (Barbarian), `worker_deckhand` (Rogue_Hooded), `worker_angler` (Mage) and `worker_boatwright` (Knight). All are recoloured, re-geared and given authored fishing clips by Agent D.
- **KayKit Medieval Hexagon Pack 1.0** by Kay Lousberg, CC0 1.0. https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0. Crate base meshes in `crate_stack` (repainted, re-stacked, lashed).
- **Kenney Nature Kit 2.1** by Kenney (www.kenney.nl), CC0 1.0. https://kenney.nl/assets/nature-kit, via the CC0 mirror https://github.com/ETdoFresh/kenney.nl. Checked as base meshes; the shipped cliffs, bushes and rocks were rebuilt bespoke.
- **Kenney Pirate Kit 1.1, Fantasy Town Kit 1.0, Food Kit 1.2** by Kenney, CC0 1.0 (same mirror). Reference only; nothing ships unchanged.
- **Everything else in `public/assets/world/` and the fisher gear** (hat, satchel, cuffs, nets, charms) is original work by Agent D, built in Blender (bpy) and released CC0 with the game. It is all painted with our own procedural atlas, `public/assets/world/_shared/cove_atlas.jpg` and `cove_net.png`.
- **Concept art** in `art/concepts/world/` was generated with Qwen-Image / Qwen-Image-Lightning (Apache-2.0) on Casper's Hugging Face. Building cards in `public/art/buildings/` are by Agent F.
- Tools: Blender 5.2 (bpy, GPL; output is ours), glTF-Transform (MIT), meshoptimizer (MIT), three.js (MIT).

## Fish
All fish art is generated on Casper's Hugging Face account (user Casper565); no third-party fish assets are used.
- Concepts (`art/concepts/fish/<id>.webp`): Qwen-Image via `mcp-tools/Qwen-Image` — model licence Apache-2.0. Prompt template: `art/prompt-template.md`.
- Previews (`public/assets/fish/<id>/preview.webp`): those concepts with the background removed locally by rembg (MIT) using the IS-Net general-use model (`isnet-general-use.onnx`, from the rembg GitHub releases, Apache-2.0).
- 3D models: built in Blender (`bpy`, GPL; the output models are our own work) from the concepts. TRELLIS.2 (MIT) is not used, because its output can't be downloaded here.

| id | Concept | Preview | 3D |
|---|---|---|---|
| storm_marlin | Qwen-Image, seed 1519908445 (approved) | rembg cut-out | pending |
| temple_manta | Qwen-Image, seed 2053703266 (approved) | rembg cut-out | pending |
| cathedral_jelly | Qwen-Image, seed 1330003283 (not approved yet) | rembg cut-out | — |

Round-2 Driftwood Cove takes (glasswing_sardine, driftback, compass_flounder, shellback_blenny, kelp_wraith, seaglass_puffer, old_mooring) are choice-sheet concepts in `.cache/agent-c/`; each one is added here once Casper picks it. The rejected round-1 concepts live in `art/concepts/fish/_rejected/`. They are not used in the game.

## Fonts
Self-hosted in `public/fonts/` (licence texts: `public/fonts/OFL-*.txt`), from the `@fontsource` npm packages (latin subset, woff2). Both are licensed under the SIL Open Font License 1.1. Type pairing "Chartroom", picked by Casper.

| Font | Used for | Copyright |
|---|---|---|
| IM Fell English SC | titles, fish and gear names, the carved plank buttons | The IM Fell types are digitised by Igino Marini; OFL notice as shipped by Google Fonts |
| Alegreya Sans (500, 500 italic, 700, 800) | text and all numbers | Copyright 2013 The Alegreya Sans Project Authors (github.com/huertatipografica/Alegreya-Sans) |

## UI icons and textures
- UI icons (`src/ui/icons.js`): original SVG drawings made for this game by Agent B. No icon set is used.
- Paper and driftwood textures (`src/ui/textures/`): generated procedurally by Agent B (numpy noise). Our own work.

## Idle machines (net_rig, reel_mill, cannery, l1–l3)
- `public/assets/world/{net_rig,reel_mill,cannery}_l{1,2,3}/` (model.glb + preview.webp): original work, built procedurally in Blender 5.2 (bpy, GPL; the output models are our own) by the Blender machines agent, released CC0 with the game. No kit pieces are used. They are painted with the shared `cove_atlas.jpg` / `cove_net.png`, and the AO and weathering are baked into the vertex colours.
- Compressed with glTF-Transform (MIT) and meshoptimizer (MIT). Previews and contact sheets are rendered with three.js (MIT) in Playwright (Apache-2.0).

## Sea world: wrecks, coral, arch, kelp, buoy, treasure chests
- `public/assets/world/{wreck_brig,wreck_skiff,coral_*,coral_bed_a,coral_bed_b,sea_arch,kelp_cathedral_pillar,marker_buoy,treasure_chest_wood,treasure_chest_silver,treasure_chest_gold}/` (model.glb + preview.webp): original work, built procedurally in Blender (bpy, GPL; the output models are our own) by the Blender sea agent, released CC0 with the game. No kit pieces are used. They are painted with the shared `cove_atlas.jpg` / `cove_net.png`. Coral colours are per-vertex colour ramps on the atlas's flat cell (no new texture). AO, algae, the wet band at the waterline and gull streaks are baked into the vertex colours.
- Compressed with glTF-Transform (MIT) and meshoptimizer (MIT). Previews and contact sheets are rendered with three.js (MIT) in Playwright (Apache-2.0).

## Sea monsters (mossneck, anchorjaw_leviathan, drowned_lighthouse)
- `public/assets/fish/{mossneck,anchorjaw_leviathan,drowned_lighthouse}/` (model.glb + preview.webp): original work, built procedurally in Blender 5.2 (bpy, GPL; the output models are our own) by the Blender monsters agent, released CC0 with the game. No kit pieces, scans or generated images are used. Textures are painted procedurally (numpy noise over baked position/normal/AO maps) and baked to 1024 base colour, 512 emissive and 256 metal/rough WebP maps.
- Compressed with glTF-Transform (MIT), meshoptimizer (MIT) and sharp (Apache-2.0). Previews and contact sheets are rendered with three.js (MIT) in Playwright (Apache-2.0).

## World makeover, 24 Dec 2026 (sizes only, no new art)
- Every model and picture in `public/assets/` is the same work as listed above, packed smaller: glTF-Transform 4 (MIT), meshoptimizer (MIT) and sharp (Apache-2.0) for models, Pillow (HPND) for pictures. Sources, prompts and the licence of each file: `art/manifests/{world,fish,character,vfx}.json` (kept outside the build; the manifests in `public/assets/` hold only what the game reads).
- `public/assets/world/_shared/cove_atlas.webp`, `cove_net.webp`: the atlas and net textures by Agent D (CC0), converted to webp.
- `public/assets/character/clips.bin`: the KayKit Adventurers 1.0 clips (Kay Lousberg, CC0 1.0) and Agent D's authored fishing clips (CC0), one shared copy instead of four.
- `public/assets/fish/mossneck/chain.webp`: cut from our own `mossneck/rest.webp` (Qwen-Image, Apache-2.0).
- `public/assets/boats/*`: the boats by Agent G, now listed in their manifest.
- Sky, sea walls, gulls, pennants, camp fire, foam and seasonal air are drawn by our own code.
## Makeover 24 Dec 2026: UI
- `public/art/**`: the same paintings as before (generated: Qwen-Image / Qwen-Image-Lightning, Apache-2.0, cut out with rembg, MIT), scaled to the size they are shown at and compressed again. The full registry with the licence of every picture is `art/registry.json`; the game loads the short `public/data/art.json`.
- `public/art/title/chase_small.webp`, `chase_big.webp` (loading screen): scaled from our own fish cut-outs `chartline_mackerel` and `anchorjaw_leviathan`.
- New UI icons (`src/ui/icons.js`: wheel, chest, film, hand, sound, soundOff): original SVG drawings made for this game. No icon set is used.

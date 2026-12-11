# AberMUD IV Graphical Edition — To-Do List

## Standard Workflow for Every New Room Photo

Whenever a new 1980s fantasy room painting is added to `web/public/rooms/<roomKey>.jpg`, complete **all three steps**:

1. **Generate & save artwork** (`web/public/rooms/<roomKey>.jpg`, 16:9 oil-painting style inspired by 1980s Tolkien, Sword & Sorcery, and Terry Pratchett fantasy book covers).
2. **Review weather exposure & generate bitmap mask**:
   - **Outdoors room** (`Outdoors` flag, open sky): no mask needed — full-frame weather applies automatically.
   - **Indoor room with visible outdoor openings** (windows, open doorways, archways, balconies):
     1. Measure the opening polygon coordinates (`0–100%`) against the image.
     2. Add the room entry to `scripts/weather-masks.json`.
     3. Run `npm run masks` to build `web/public/rooms/masks/<roomKey>.png`.
     4. Visually verify the mask hugs every window/doorway edge cleanly.
   - **Sealed indoor / underground room** (caves, tunnels, windowless crypts):
     - Add `"<roomKey>"` to the `"sheltered"` list in `scripts/weather-masks.json`.
3. **Run the audit check**:
   ```bash
   npm run audit-rooms
   ```
   Confirm `0` unreviewed indoor room photos remain, then commit both the artwork and its mask/config together.

---

## Room Artwork & Weather Mask Progress

### Completed Zones & Rooms (742 / 742 — ALL 32 ZONES 100% ILLUSTRATED & AUDITED `[OK]`!)

| Zone | Rooms Illustrated | Weather Setup | Status |
| :--- | :---: | :--- | :--- |
| `START` | **2 / 2** | 2 masked (`start1`, `start2`) | [x] 100% Complete |
| `HAVEN` | **1 / 1** | 1 masked (`haven1`) | [x] 100% Complete |
| `VILLAGE` | **25 / 25** | 9 outdoors, 7 masked (`village8`, `village9`, `village10`, `village15`, `village23`, `village24`, `village25`), 9 sheltered | [x] 100% Complete |
| `VALLEY` | **44 / 44** | 41 outdoors, 1 masked (`valley34`), 2 sheltered (`valley71`, `valley72`) | [x] 100% Complete |
| `BLIZZARD` | **90 / 90** | 26 outdoors, 4 masked (`blizzard4`, `blizzard5`, `blizzard113`, `blizzard122`), 60 sheltered | [x] 100% Complete |
| `SEA` | **12 / 12** | 11 open-ocean masked (`sea1–sea11`), 1 sheltered underwater (`sea12`) | [x] 100% Complete |
| `FOREST` | **15 / 15** | 13 outdoors, 1 masked (`forest34` *The Troll's Cave*), 1 sheltered (`forest1`) | [x] 100% Complete |
| `OPERA` | **29 / 29** | 29 sheltered Gothic opera house & subterranean lake/cellars (`opera8–opera36`) | [x] 100% Complete |
| `EFOREST` | **66 / 66** | 14 outdoors, 4 masked (`eforest4`, `eforest16`, `eforest19`, `eforest38`), 48 sheltered | [x] 100% Complete |
| `PIT` | **1 / 1** | 1 sheltered (`pit1`) | [x] 100% Complete |
| `DEAD` | **3 / 3** | 3 sheltered (`dead1–dead3`) | [x] 100% Complete |
| `MOOR` | **11 / 11** | 11 outdoors (`moor1–moor11`) | [x] 100% Complete |
| `ISLAND` | **12 / 12** | 11 outdoors, 1 open-air masked (`island12`) | [x] 100% Complete |
| `OAKTREE` | **21 / 21** | 13 outdoors, 4 masked (`oaktree7`, `oaktree9`, `oaktree10`, `oaktree12`), 4 sheltered (`oaktree8`, `oaktree19–oaktree21`) | [x] 100% Complete |
| `CHURCH` | **22 / 22** | 5 outdoors, 9 masked (`church1`, `church2`, `church5`, `church10–church12`, `church19`, `church21`, `church22`), 8 sheltered | [x] 100% Complete |
| `CASTLE` | **18 / 18** | 3 outdoors, 4 masked (`castle2`, `castle5`, `castle11`, `castle12`), 11 sheltered | [x] 100% Complete |
| `ICECAVE` | **17 / 17** | 1 cave-mouth masked (`icecave1`), 16 sheltered | [x] 100% Complete |
| `QUARRY` | **18 / 18** | 3 open-air quarry masked (`quarry1–quarry3`), 15 sheltered underground shafts/tunnels | [x] 100% Complete |
| `CAVE` | **40 / 40** | 1 panoramic tower lookout masked (`cave31`), 39 sheltered dwarven fortress & caverns | [x] 100% Complete |
| `LABYRINTH` | **28 / 28** | 28 sheltered subterranean pillared maze & Minotaur's Lair (`labyrinth1–labyrinth28`) | [x] 100% Complete |
| `ORCHOLD` | **32 / 32** | 5 outdoors, 1 escape-tunnel mouth masked (`orchold29`), 26 sheltered orc tunnels & Throne Room | [x] 100% Complete |
| `CATACOMB` | **47 / 47** | 47 sheltered ancient crypts, abyss ledges, Hall of Challenging & Final Resting Place | [x] 100% Complete |
| `LIMBO` | **1 / 1** | 1 sheltered (`limbo1`) | [x] 100% Complete |
| `TREEHOUSE` | **4 / 4** | 3 canopy-open masked (`treehouse1–treehouse3`), 1 sheltered (`treehouse4`) | [x] 100% Complete |
| `LEDGE` | **8 / 8** | 5 outdoors, 1 cavemouth masked (`ledge5`), 2 sheltered (`ledge6`, `ledge7`) | [x] 100% Complete |
| `DUNGEON` | **10 / 10** | 10 sheltered castle dungeon corridors, cells & guardroom (`dungeon1–dungeon10`) | [x] 100% Complete |
| `TOWER` | **13 / 13** | 2 masked (`tower11` window, `tower13` window ledge), 11 sheltered arcane tower rooms | [x] 100% Complete |
| `PIRATE` | **14 / 14** | 4 outdoors, 5 masked (`pirate9` portholes, `pirate14`, `pirate15` stern windows, `pirate16`, `pirate17`), 5 sheltered | [x] 100% Complete |
| `WASTE` | **19 / 19** | 19 sheltered volcanic fire-plane halls, molten fountains & crystal dome (`waste1–waste19`) | [x] 100% Complete |
| `HOME` | **20 / 20** | 3 masked (`home5`, `home6`, `home11` round hobbit window), 17 sheltered wizard sanctums | [x] 100% Complete |
| `HEAVEN` | **36 / 36** | 36 sheltered eternal celestial clouds, Eden, Diamond Palace & Norse Valhalla | [x] 100% Complete |
| `ZORK` | **63 / 63** | 28 masked (`zork2–22`, `zork31–32`, `zork54–57`, `zork64`), 35 sheltered | [x] 100% Complete |
| **Total** | **742 / 742** | **160 outdoors, 97 PNG weather masks, 485 sheltered — 742/742 `[OK]` (100%!)** | [x] 100% Complete |

*(Full room-by-room audit can be verified anytime with `npm run audit-rooms`.)*

### Scheduled Batch Queue (6 Images / Batch — Respects ~5h Token/Quota Window)

Each scheduled run takes the **first unchecked batch (max 6 images)**, generates artwork in the shared 1980s fantasy oil-painting style, cuts out mob sprites to transparent PNGs (`scripts/cutout-mob.ps1`), generates indoor PNG weather masks (`scripts/weather-masks.json` + `npm run masks`) or marks windowless rooms `"sheltered"`, runs `npm run audit-rooms`, updates this list, and commits + pushes to `origin main`.

#### Batch 1 — Starter Peaceful Mobs + Village/Valley Connectors (6 images) — COMPLETE
- [x] Mob `puff` (`puff_peaceful.png`) — **Puff the Fractal Dragon** (*The Village Church*, `start2`) — 1 peaceful sprite
- [x] Mob `chicken` (`chicken_peaceful.png`) — **Chicken Licken** (*South End Of Bridge*, `valley19`) — 1 peaceful sprite
- [x] Room `valley19` — **South End Of Bridge** (`Outdoors`) — full-frame outdoors
- [x] Room `blizzard93` — **Stream Bank** (`Outdoors`) — full-frame outdoors
- [x] Room `village2` — **Village Track** (`Outdoors`) — full-frame outdoors
- [x] Room `village3` — **Village Road** (`Outdoors`) — full-frame outdoors

#### Batch 2 — Seamas the Leprechaun (4 states) + The Old Seadog Inn (6 images) — COMPLETE
- [x] Mob `seamas` (`seamas_{peaceful,aggressive,injured,dead}.png`) — **Seamas** (*Stream Bank*, `blizzard93`, HP 70) — all 4 combat states
- [x] Room `village7` — **Inn Yard** (`Outdoors`) — full-frame outdoors
- [x] Room `village8` — **The Old Seadog** *(indoor pub)* — + indoor weather mask (`masks/village8.png`)

#### Batch 3 — The Piper (4 states) + Valley Forest (6 images) — COMPLETE
- [x] Mob `the_piper` (`the_piper_{peaceful,aggressive,injured,dead}.png`) — **The Piper** (*Forests Edge*, `valley31`, HP 50) — all 4 combat states
- [x] Room `valley25` — **Pool** (`Outdoors`) — full-frame outdoors
- [x] Room `valley31` — **Forests Edge** (`Outdoors`) — full-frame outdoors

#### Batch 4 — Illustrated-Region Mobs Complete! (28 sprites via Gemini Nano Banana 2.1) — COMPLETE
- [x] Mob `chicken` (`chicken_{peaceful,aggressive,injured,dead}.png`) — **Chicken Licken** (*South End Of Bridge*, `valley19`, HP 50) — all 4 combat states
- [x] Mob `the_butterfly` (`the_butterfly_{peaceful,aggressive,dead}.png`) — **The Butterfly** (*In The Woods*, `blizzard86`, HP 1) — all reachable states
- [x] Mob `the_ghoul` (`the_ghoul_{peaceful,aggressive,injured,dead}.png`) — **The Ghoul** (*The Crypt*, `blizzard30`, HP 40) — all 4 combat states
- [x] Mob `the_figure` (`the_figure_{peaceful,aggressive,injured,dead}.png`) — **The Figure** (*Library Entrance*, `blizzard31`, HP 90) — all 4 combat states
- [x] Mob `the_ogre` (`the_ogre_{peaceful,aggressive,injured,dead}.png`) — **The Ogre** (*Guard Room*, `blizzard45`, HP 40) — all 4 combat states
- [x] Mob `riatha` (`riatha_{peaceful,aggressive,injured,dead}.png`) — **Riatha** (*The Temple*, `blizzard66`, HP 50) — all 4 combat states
- [x] Mob `the_hermit` (`the_hermit_{peaceful,aggressive,injured,dead}.png`) — **The Hermit** (*The Hermit's Hut*, `blizzard113`, HP 60) — all 4 combat states
- [x] Mob `the_cricket` (`the_cricket_{peaceful,dead}.png`) — **The Cricket** (*Limestone Grotto*, `blizzard22`, HP 2) — peaceful + dead states

#### Batch 5 — Complete VILLAGE (15 rooms), VALLEY (36 rooms), and BLIZZARD (79 rooms) via Neighbor-Continuity Pipeline (`scripts/generate-zone-rooms.mjs`) — COMPLETE
- [x] Mob `the_rat` (`the_rat_{peaceful,aggressive,injured,dead}.png`) — **The Rat** (*Kitchens' Store Room*, `castle15`, HP 20) — all 4 combat states
- [x] All 25/25 `VILLAGE` rooms (`village1–village25`) + 6 new PNG weather masks (`village9`, `village10`, `village15`, `village23`, `village24`, `village25`) & 9 sheltered tunnels/cellars
- [x] All 44/44 `VALLEY` rooms + PNG weather mask (`valley34` *Hidden Hut*)
- [x] All 90/90 `BLIZZARD` rooms + 4 new PNG weather masks (`blizzard4`, `blizzard5`, `blizzard113`, `blizzard122`) & 60 sheltered underground chambers

#### Batch 6 — Complete SEA (12 rooms), FOREST (15 rooms), The Troll & The Fuzzball (35 images) — COMPLETE
- [x] All 12/12 `SEA` rooms (`sea1–sea12`) + 11 open-ocean weather masks (`sea1–sea11`) & sheltered underwater `sea12`
- [x] All 15/15 `FOREST` rooms (`forest1`, `forest21–forest34`) + cave-mouth mask (`forest34`) & sheltered `forest1`
- [x] Mob `the_troll` (`the_troll_{peaceful,aggressive,injured,dead}.png`) — **The Troll** (*The Troll's Cave*, `forest34`, HP 100) — all 4 combat states
- [x] Mob `the_fuzzball` (`the_fuzzball_{peaceful,aggressive,injured,dead}.png`) — **The Fuzzball** (*Forest*, `forest26`, HP 5) — all 4 combat states

#### Batch 7 — Complete OPERA (29 rooms + 4 mobs) & EFOREST (66 rooms + 19 mobs) (187 images) — COMPLETE
- [x] All 29/29 `OPERA` rooms (`opera8–opera36`, all sheltered) + 4 combat mobs (`andre`, `carlotta`, `ratcatcher`, `joseph` — 16 sprites) + chandelier/furnace/lair light overlays
- [x] All 66/66 `EFOREST` rooms (`eforest2–eforest67`, 4 sub-biomes) + 4 PNG weather masks (`eforest4`, `eforest16`, `eforest19`, `eforest38`), 48 sheltered + `eforest10` starlight sparkles
- [x] All 19 `EFOREST` combat mobs (`the_bear`, `loonitherin`, `rotty`, `cerberus`, `asmadeus`, `asmodeus`, `the_succubus`, `the_captain`, `the_jailor`, `the_prisoner`, `the_gargoyle`, `guido`, `nunzio`, `the_lich`, `priest`, `keldar`, `gorden`, `commander`, `truffle` — 76 sprites)

#### Batch 8 — Connected Surface Wave 1: PIT (1), DEAD (3), MOOR (11), ISLAND (12), OAKTREE (21), CHURCH (22) + 5 Full Combat Mobs (90 images) — COMPLETE
- [x] All 70 rooms across `PIT`, `DEAD`, `MOOR`, `ISLAND`, `OAKTREE`, and `CHURCH` + 14 new PNG weather masks (`island12`, `oaktree7`, `oaktree9`, `oaktree10`, `oaktree12`, `church1`, `church2`, `church5`, `church10–church12`, `church19`, `church21`, `church22`) & 16 sheltered rooms
- [x] All 5 Wave 1 combat mobs (`the_native`, `viola`, `cosimo`, `the_vixen`, `the_zombie`) — all 4 states each (20 transparent PNG sprites) generated, cut out, and visually verified

#### Batch 9 — Connected Classic Dungeons Wave 2: CASTLE (18), ICECAVE (17), QUARRY (18), CAVE (40) + 11 Full Combat Mobs (137 images) — COMPLETE
- [x] All 93 rooms across `CASTLE`, `ICECAVE`, `QUARRY`, and `CAVE` + 9 new PNG weather masks (`castle2`, `castle5`, `castle11`, `castle12`, `icecave1`, `quarry1–quarry3`, `cave31`) & 81 sheltered subterranean chambers (447/447 `[OK]`)
- [x] All 11 Wave 2 combat mobs (`the_golem`, `the_guardian`, `the_unicorn`, `the_gambler`, `bomber`, `owin`, `glowin`, `smythe`, `dio`, `the_dragon`, `the_haggis`) — all 4 states each (44 transparent PNG sprites) generated, cut out, and visually verified
- [x] Added dungeon forge/torch/brazier/arcane/crystal-pool lighting FX & cave ambience in `web/public/scene-fx.js`

#### Batch 10 — Connected Deep Dungeons Wave 3: LABYRINTH (28), ORCHOLD (32), CATACOMB (47) + 15 Full Combat Mobs (167 images) — COMPLETE
- [x] All 107 rooms across `LABYRINTH`, `ORCHOLD`, and `CATACOMB` + escape-tunnel mouth weather mask (`orchold29`) & 101 sheltered subterranean rooms (554/554 `[OK]`)
- [x] All 15 Wave 3 combat mobs (`the_minotaur`, `the_watchman`, `andy`, `mandy`, `randy`, `sandy`, `brandy`, `the_usher`, `the_king`, `the_shadow`, `the_ghost`, `the_skeleton`, `the_defender`, `the_beggar`, `the_seraph`) — all 4 states each (60 transparent PNG sprites) generated, cut out, and visually verified
- [x] Added Minotaur's Lair, Orc Throne Room, Beggar's Room, Updraft Chamber, Hall of Challenging & Final Resting Place lighting FX + cave ambience in `web/public/scene-fx.js`

#### Batch 11 — Quest & Boss Realms Wave 4: LIMBO (1), TREEHOUSE (4), LEDGE (8), DUNGEON (10), TOWER (13), PIRATE (14), WASTE (19) + 23 Full Combat Mobs (161 images) — COMPLETE
- [x] All 69 rooms across `LIMBO`, `TREEHOUSE`, `LEDGE`, `DUNGEON`, `TOWER`, `PIRATE`, and `WASTE` + 11 new PNG weather masks (`treehouse1–treehouse3`, `ledge5`, `tower11`, `tower13`, `pirate9`, `pirate14–pirate17`) & 49 sheltered rooms
- [x] All 23 Wave 4 combat mobs (`ottimo`, `the_maggot`, `snake`, `workman`, `photographer`, `the_ringbearer`, `the_elf`, `the_wraith`, `shazareth`, `the_cat`, `redbeard`, `pegleg`, `patch`, `gruel`, `hook`, `scurge`, `the_beast`, `the_wolf`, `the_flame`, `the_efreet`, `the_guard`, `the_lavaman`, `the_djinni`) — all 4 states each (92 transparent PNG sprites) generated, cut out, and verified

#### Batch 12 — Final Wave 5: HOME (20/20), HEAVEN (36/36), ZORK (63/63) + 13 Mobs (165 images) — 100% WORLD COMPLETE!
- [x] All 20/20 `HOME`, 36/36 `HEAVEN`, and 63/63 `ZORK` rooms + 31 new PNG weather masks & 88 sheltered rooms — **742 / 742 rooms `[OK]` (100%!)**
- [x] All 13 Wave 5 mobs (`ela` & `mannie` peaceful-only + all 11 `HEAVEN` 4-state combat mobs: `peter`, `joepa`, `thor`, `agnes`, `odin`, `valkyrie`, `terrance`, `the_giant`, `the_great`, `the_bison`, `the_coyote` — 46 transparent PNG sprites) generated, cut out, and verified!

---

## NPC Mob Artwork & Combat-State Sprites (Same Image Tool as Rooms — Hold for Now)

Each mob uses transparent-background PNGs in `web/public/mobs/` (auto-discovered by `bridge/server.mjs`), generated with the **same built-in image generator** we use for the room paintings, then cut out cleanly to transparent PNG. Until real PNGs are generated, the client renders the 4-state outline SVG sprites (`peaceful`, `aggressive`, `injured`, `dead`) live on `#sceneMobStage`.

### Shared 1980s Fantasy Genre & Art Direction (Must Match Room Scenes)
All NPC mobs, monsters, and characters MUST be generated in the **exact same genre and visual style** as the room paintings so characters blend seamlessly into the scenes:
- **Medium & Brushwork**: Traditional 1980s hand-painted oil-on-canvas / gouache fantasy book cover illustration with warm rich shadows, visible painterly texture, weathered fabrics, hammered steel, and atmospheric rim lighting.
- **Genre Blend**:
  - **High Fantasy (Tolkien)**: Classic mythic proportions, authentic medieval/fantasy garments, dwarven/elven/wizard craftsmanship (inspired by Alan Lee, John Howe, Larry Elmore, and 1980s UK adventure gamebook covers).
  - **Sword & Sorcery**: Gritty dungeon-crawling beasts, heroic warriors, tattered cloaks, battle-worn weapons, and dramatic combat silhouettes for `aggressive`, `injured`, and `dead` poses.
  - **Comic Fantasy (Terry Pratchett / Josh Kirby)**: Expressive faces, satirical flair, and quirky British MUD charm for humorous characters (`Puff`, `Chicken`, `Seamas`, `The Haggis`, `Glowin`, `Dio`, `The Bard`).
- **Consistency Rules**: Full-body character painted cleanly against a uniform plain backdrop for crisp alpha cutout; **no** modern 3D CGI, **no** anime/cartoon vector look, **no** text or borders.

### Naming Convention
- **Peaceful-only mobs (1 sprite)**: `web/public/mobs/<slug>_peaceful.png` (or `<slug>.png`)
- **Combat-capable mobs (4 sprites)**:
  - `<slug>_peaceful.png` — calm / pre-fight idle stance
  - `<slug>_aggressive.png` — active fight stance (HP > 40%)
  - `<slug>_injured.png` — wounded / staggered stance (HP ≤ 40%)
  - `<slug>_dead.png` — defeated / fallen death scene

### Peaceful-Only Mobs (1 Sprite Needed — Stay in Peaceful Rooms / Non-Combat)
- [x] `the_bard` — **The Bard** (*Warm Haven*, `haven1` — `Peaceful`) (`web/public/mobs/the_bard_peaceful.png`)
- [x] `puff` — **Puff** (*The Village Church*, `start2` — `Peaceful`) (`web/public/mobs/puff_peaceful.png`)
- [x] `chicken` — **Chicken** (*South End Of Bridge*, `valley19`) (`web/public/mobs/chicken_peaceful.png`)
- [x] `ela` — **Ela** (*The Hobbit Hole*, `home11` — `Peaceful`) (`web/public/mobs/ela_peaceful.png`)
- [x] `mannie` — **Mannie** (*Clean Room*, `home20` — `Peaceful`) (`web/public/mobs/mannie_peaceful.png`)

### Combat-Capable Mobs (4 Sprites Each: `peaceful`, `aggressive`, `injured`, `dead`)
*ALL 101 combat mobiles + ALL 5 peaceful-only mobiles across ALL 32 zones (106 / 106 mobs — 100% COMPLETE!):*
- [x] `the_yeti` — **The Yeti** (*The Pass*, `blizzard74`, HP 80) — all 4 states generated & cut out (`web/public/mobs/the_yeti_{peaceful,aggressive,injured,dead}.png`)
- [x] `seamas` — **Seamas** (*Stream Bank*, `blizzard93`, HP 70) — all 4 states generated & cut out (`web/public/mobs/seamas_{peaceful,aggressive,injured,dead}.png`)
- [x] `the_piper` — **The Piper** (*Forests Edge*, `valley31`, HP 50) — all 4 states generated & cut out (`web/public/mobs/the_piper_{peaceful,aggressive,injured,dead}.png`)
- [x] `chicken` — **Chicken Licken** (*South End Of Bridge*, `valley19`, HP 50) — all 4 states generated & cut out (`web/public/mobs/chicken_{peaceful,aggressive,injured,dead}.png`)
- [x] `the_butterfly` — **The Butterfly** (*In The Woods*, `blizzard86`, HP 1) — `peaceful`, `aggressive`, `dead` generated & cut out
- [x] `the_ghoul` — **The Ghoul** (*The Crypt*, `blizzard30`, HP 40) — all 4 states generated & cut out
- [x] `the_figure` — **The Figure** (*Library Entrance*, `blizzard31`, HP 90) — all 4 states generated & cut out
- [x] `the_ogre` — **The Ogre** (*Guard Room*, `blizzard45`, HP 40) — all 4 states generated & cut out
- [x] `riatha` — **Riatha** (*The Temple*, `blizzard66`, HP 50) — all 4 states generated & cut out
- [x] `the_hermit` — **The Hermit** (*The Hermit's Hut*, `blizzard113`, HP 60) — all 4 states generated & cut out
- [x] `the_cricket` — **The Cricket** (*Limestone Grotto*, `blizzard22`, HP 2) — `peaceful`, `dead` generated & cut out
- [x] `the_rat` — **The Rat** (*Kitchens' Store Room*, `castle15`, HP 20) — all 4 states generated & cut out
- [x] `the_troll` — **The Troll** (*The Troll's Cave*, `forest34`, HP 100) — all 4 states generated & cut out
- [x] `the_fuzzball` — **The Fuzzball** (*Forest*, `forest26`, HP 5) — all 4 states generated & cut out
- [x] `OPERA` Mobs (`andre`, `carlotta`, `ratcatcher`, `joseph`) — all 4 states each (16 sprites) generated & cut out
- [x] `EFOREST` Mobs (`the_bear`, `loonitherin`, `rotty`, `cerberus`, `asmadeus`, `asmodeus`, `the_succubus`, `the_captain`, `the_jailor`, `the_prisoner`, `the_gargoyle`, `guido`, `nunzio`, `the_lich`, `priest`, `keldar`, `gorden`, `commander`, `truffle`) — all 4 states each (76 sprites) generated & cut out
- [x] Wave 1 Connected Mobs (`the_native`, `viola`, `cosimo`, `the_vixen`, `the_zombie`) — all 4 states each (20 sprites) generated & cut out
- [x] Wave 2 Connected Dungeon Mobs (`the_golem`, `the_guardian`, `the_unicorn`, `the_gambler`, `bomber`, `owin`, `glowin`, `smythe`, `dio`, `the_dragon`, `the_haggis`) — all 4 states each (44 sprites) generated & cut out
- [x] Wave 3 Connected Deep Dungeon Mobs (`the_minotaur`, `the_watchman`, `andy`, `mandy`, `randy`, `sandy`, `brandy`, `the_usher`, `the_king`, `the_shadow`, `the_ghost`, `the_skeleton`, `the_defender`, `the_beggar`, `the_seraph`) — all 4 states each (60 sprites) generated & cut out
- [x] Wave 4 Quest & Boss Realm Mobs (`ottimo`, `the_maggot`, `snake`, `workman`, `photographer`, `the_ringbearer`, `the_elf`, `the_wraith`, `shazareth`, `the_cat`, `redbeard`, `pegleg`, `patch`, `gruel`, `hook`, `scurge`, `the_beast`, `the_wolf`, `the_flame`, `the_efreet`, `the_guard`, `the_lavaman`, `the_djinni`) — all 4 states each (92 sprites) generated & cut out
- [x] Wave 5 `HEAVEN` Mobs (`peter`, `joepa`, `thor`, `agnes`, `odin`, `valkyrie`, `terrance`, `the_giant`, `the_great`, `the_bison`, `the_coyote`) — all 4 states each (44 sprites) generated & cut out
- [x] Background-removal helper script (`scripts/cutout-mob.ps1`) to convert chroma-key mob paintings to clean transparent PNG sprites in `web/public/mobs/`

---

## Feature Backlog

- [x] **Interactive Per-Zone Game Map (Popup Window + Fog-of-War Discovery)**:
  - Small **`🗺 Zone Map`** button inside `Local Map & Exits` (and topbar) opening a scrollable, zoomable, drag-to-pan **per-zone map popup**.
  - **Discovery / Fog-of-War**: Shows **only rooms the player has visited**, with room blocks, names, and `N / S / E / W / U / D` connectors (plus clickable jumps to adjacent explored zones).
  - **Expandable Room Registry & Per-User Location History**: Canonical room keys from `world.json` paired with persistent per-character visited arrays saved in `mud/DATA/player/map_history.json` (auto-grows as new zones/rooms are added).
- [x] Add optional ambient sound effects / subtle weather audio toggle (`web/public/audio.js` — procedural Web Audio rain, storm + lightning-synced thunder, howling blizzard wind, hail ticks, indoor acoustic muffling, crackling hearth/brazier, tavern warmth, and cavern drips)
- [x] Per-room animated light/flicker overlays (`web/public/scene-fx.js` — `object-fit: cover`-locked flickering brazier & pit in `start1`, warm glowing pit in `start2`, roaring hearth & sconces in `haven1`, ship lanterns in `village8`, arcane runes & cottage windows in `blizzard68`, bioluminescence in `valley71`, twinkling crystals in `valley72`)
- [x] **Visible & Droppable Object Sprites + Unified Compact Inspect Card**:
  - Generated **286 unique 1980s oil-painted transparent PNG object sprites** (`web/public/objects/*.png`) via 73 2×2 chroma sheets (`scripts/build-object-manifest.mjs`, `scripts/generate-object-sheets.mjs`, `scripts/slice-object-sheet.ps1`), mapping **all 478 visible & droppable objects** (`web/public/data/object-sprites.json`) with smart material/color variants (red/blue/green candles, gold/silver/platinum/copper coins, brass/silver/iron keys, etc.).
  - Fixed invisible-object filtering in `mud/gmcp.c` (matching `lojal2`: hides `state > 3` or empty `olongt(i, state)` from mortals while showing ghosted violet `INVIS` / `INVIS · --` items to Wizards+ `level >= 12`), auto-discovered `objectArt` in `bridge/server.mjs`, removed `ATK`/`AC` clutter from room icons (gating numeric stats to Wizards+), and unified item clicks and `examine` / `ex` / `look at` commands into a single compact Inspect Card with live MUD description capture.
- [x] **Visual Mask Preview Overlay (Arch-Wizard+)**: `Ctrl+Shift+M` / `Alt+M` or `🎭 Mask` button (restricted to `level >= 10000`, `LVL_ARCHWIZARD`) — live mask hatch overlay, 10% image-space coordinate grid, hover `x%/y%` cursor readout, and instant 6-state weather preview buttons.
- [x] **HUD & Layout Refinements**: Centered room title at top, moved **Objects in Room** to bottom-left, moved **Sit/Stand** and **Flee!** controls into **Movement**, kept the top vitals bar pure read-only status (`STANCE` + combat banner), simplified connection indicator to **Game Status UP / DOWN**, and increased Local Map & Zone Map font sizes and box widths.
- [x] **Expanded Procedural Ambient Audio**: Added tavern/pub voice rumble & clinking glasses (`haven1`, `village8`), seaside ocean waves & seagulls (`SEA`, `ISLAND`, `PIRATE`, shore rooms), and stream/underwater ambience alongside weather & hearth audio.
- [x] **Multiplayer Presence, Level-Coloured Sprites & Messaging**:
  - **Active Users** header stat & popout (live `gmcp.c` `users` list; names-only for mortals, room title + zone key for Wizards+; triggered via header pill or `user`/`users`).
  - **Level-Coloured Player Icons & Distinct Wizard+ Sprite**: 9-tier colour progression (Novice through God) with a custom Wizard hat/robe/staff sprite across all 4 poses for Wizards+ (`level >= 12`) and halos for Arch-Wizard / God.
  - **Speech Bubbles, Remote Notifications & Session Messages Inbox**: Overhead speech bubbles for same-room `tell`/`say`, floating `<name> tells you:` / `<name> shouts:` toasts for remote messages, and a per-login `💬 Messages` header inbox with unread badge and 1-click Reply.
- [x] **Combat Spells & Aggression-Aware Border Hue**:
  - Level- and inventory-aware **Combat Spell buttons** during fights (on-scene Spell Dock + opponent popover): `Missile`, `Fireball` (★ Sulphur), `Shock` (★ Lodestone), `Frost` (★ Wintergreen), Powerstone cast-% tooltips, PvP `Cripple`/`Blind`, Wizard+ `Zap`/`Heal`, and carried `Potion`.
  - Aggression-aware edge border aura (`gmcp.c` `chkfight()`): narrow blue for Peaceful, none for safe non-peaceful rooms, narrow red only when an aggressive mob is present, heavy pulsing red during active combat.
- [x] **Interactive Help & WizHelp Popups**: `? Help` (all players) and `✦ WizHelp` (Wizards+, automatically appending Arch-Wizard `help3` & God `help4` tables by rank) parsed directly from `mud/DATA/info/help1`–`help4` & `fullhelp` via `/api/help`, displayed in the classic 2-column grouped table format; clicking any command opens its syntax, description, clickable Usage Example, and pre-filled command input with **Run Command**, **Back**, and **Cancel**.
- [x] **Docker Deployment & Fresh-Install Packaging**: Multi-stage `Dockerfile`, `docker-compose.yml`, `docker-entrypoint.sh`, `.dockerignore`, `.gitattributes`, `mud/reset-fresh-install.sh`, and verified clean new-install Docker image with persistent player/log volumes.

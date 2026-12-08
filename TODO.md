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

### Completed Rooms (32 / 742) — Temple-to-Village Route, Warm Haven, Stream Bank, Village Shore & Jetty!

| Room Key | Title | Flags | Weather Setup | Status |
| :--- | :--- | :--- | :--- | :--- |
| `start1` | The Temple Of Paradise | `Peaceful` | Masked (`masks/start1.png` — south stone doorway) | [x] Done |
| `start2` | The Village Church | `Peaceful` | Masked (`masks/start2.png` — 2 left windows, arched doorway, right window) | [x] Done |
| `haven1` | Warm Haven | `Peaceful`, `Party` | Masked (`masks/haven1.png` — 3 leaded windows + open snowy mountain door) | [x] Done |
| `village1` | The Village Green | `Outdoors` | Full-frame outdoors | [x] Done |
| `village2` | Village Track | `Outdoors` | Full-frame outdoors | [x] Done |
| `village3` | Village Road | `Outdoors` | Full-frame outdoors | [x] Done |
| `village4` | Yard | `Outdoors` | Full-frame outdoors | [x] Done |
| `village5` | Narrow Alley | `Outdoors` | Full-frame outdoors | [x] Done |
| `village6` | Village Road | `Outdoors` | Full-frame outdoors | [x] Done |
| `village7` | Inn Yard | `Outdoors` | Full-frame outdoors | [x] Done |
| `village8` | The Old Seadog | *(none)* | Masked (`masks/village8.png` — 2 left panes, ajar west door, back sea window) | [x] Done |
| `village12` | Village Shore | `Outdoors` | Full-frame outdoors | [x] Done |
| `village13` | The Jetty | `Outdoors` | Full-frame outdoors | [x] Done |
| `valley19` | South End Of Bridge | `Outdoors` | Full-frame outdoors | [x] Done |
| `valley24` | Forest Track | `Outdoors` | Full-frame outdoors | [x] Done |
| `valley25` | Pool | `Outdoors` | Full-frame outdoors | [x] Done |
| `valley31` | Forests Edge | `Outdoors` | Full-frame outdoors | [x] Done |
| `valley32` | End Of Valley | `Outdoors` | Full-frame outdoors | [x] Done |
| `valley62` | End Of Gap | `Outdoors` | Full-frame outdoors | [x] Done |
| `valley71` | Deep Tunnel | *(none)* | Sheltered underground (`weather-masks.json`) | [x] Done |
| `valley72` | Dark Tunnel | *(none)* | Sheltered underground (`weather-masks.json`) | [x] Done |
| `blizzard68` | Gate of Sorcerers | `Cold`, `Outdoors` | Full-frame outdoors (auto snow/blizzard) | [x] Done |
| `blizzard2` | Blizzard | `Cold`, `Outdoors` | Full-frame outdoors (auto snow/blizzard) | [x] Done |
| `blizzard1` | Blizzard Pass | `Cold`, `Outdoors` | Full-frame outdoors (auto snow/blizzard) | [x] Done |
| `blizzard74` | The Pass | `Cold`, `Outdoors` | Full-frame outdoors (auto snow/blizzard) | [x] Done |
| `blizzard75` | Narrow Pass | `Cold`, `Outdoors` | Full-frame outdoors (auto snow/blizzard) | [x] Done |
| `blizzard76` | The Pass | `Cold`, `Outdoors` | Full-frame outdoors (auto snow/blizzard) | [x] Done |
| `blizzard79` | Southern Pass | `Cold`, `Outdoors` | Full-frame outdoors (auto snow/blizzard) | [x] Done |
| `blizzard80` | The End Of The Pass | `Outdoors` | Full-frame outdoors | [x] Done |
| `blizzard81` | The Valley | `Outdoors` | Full-frame outdoors | [x] Done |
| `blizzard82` | The Humpbacked Bridge | `Outdoors` | Full-frame outdoors | [x] Done |
| `blizzard93` | Stream Bank | `Outdoors` | Full-frame outdoors | [x] Done |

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

#### Batch 5 — Village Streets, Shore, Jetty & The Rat (5 rooms + 1 mob done; Hospital next)
- [x] Mob `the_rat` (`the_rat_{peaceful,aggressive,injured,dead}.png`) — **The Rat** (*Kitchens' Store Room*, `castle15`, HP 20) — all 4 combat states
- [x] Room `village4` — **Yard** (`Outdoors`) — full-frame outdoors
- [x] Room `village5` — **Narrow Alley** (`Outdoors`) — full-frame outdoors
- [x] Room `village6` — **Village Road** (`Outdoors`) — full-frame outdoors
- [x] Room `village12` — **Village Shore** (`Outdoors`) — full-frame outdoors
- [x] Room `village13` — **The Jetty** (`Outdoors`) — full-frame outdoors
- [ ] Room `village25` — **The Village Hospital** (`Peaceful`, *indoor*) — + indoor weather mask (`masks/village25.png`)

#### Batch 6 — Village Inn Backrooms, Well & Sea Cave (6 room paintings)
- [ ] Room `village9` — **Behind The Bar** *(indoor)* — review mask / sheltered
- [ ] Room `village10` — **Barman's Room** *(indoor)* — + window weather mask
- [ ] Room `village11` — **Cellar Steps** *(indoor/underground)* — sheltered
- [ ] Room `village15` — **Down The Well** *(underground)* — sheltered
- [ ] Room `village23` — **Sea Cave** *(cave)* — review cave-mouth mask / sheltered
- [ ] Room `village24` — **Secret Cove** (`NoMobiles`) — review opening mask / outdoors

#### Batch 7 — Woods, Forest Edge & The Haggis (6 images)
- [ ] Room `blizzard86` — **In The Woods** (`Outdoors`) — full-frame outdoors
- [ ] Room `valley26` — **Forests Edge** (`Outdoors`) — full-frame outdoors
- [ ] Mob `the_haggis` (`the_haggis_{peaceful,aggressive,injured,dead}.png`) — **The Haggis** (*The Lair Of The Haggis*, `cave42`, HP 50) — 4 combat states

#### Batch 8+ — Blizzard Dungeon Rooms, Dwarves, Cave & Tower Zones
- [ ] Blizzard interior/mob rooms (`blizzard22`, `blizzard30`, `blizzard31`, `blizzard45`, `blizzard66`, `blizzard113`) + `cave42` (*The Lair Of The Haggis*) + Dwarves (`bomber`, `owin`, `glowin`, `smythe`, `dio` — 4 states each) + Classic Bosses (`the_wraith`, `shazareth`, `the_dragon`, `the_golem`, `the_zombie`)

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
- [ ] `ela` — **Ela** (*The Hobbit Hole*, `home11` — `Peaceful`)
- [ ] `mannie` — **Mannie** (*Clean Room*, `home20` — `Peaceful`)

### Combat-Capable Mobs (4 Sprites Each: `peaceful`, `aggressive`, `injured`, `dead`)
*101 total combat mobiles across all zones (12 completed, 89 remaining — ALL 13 mobs across START/HAVEN/VILLAGE/VALLEY/BLIZZARD + The Rat complete!):*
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
- [ ] `the_fuzzball` — **The Fuzzball** (*Forest*, `forest26`, 2 hops from illustrated Valley) — 4 states
- [ ] `the_haggis` — **The Haggis** (*The Lair Of The Haggis*, `cave42`, HP 50) — 4 states
- [ ] `rotty` — **Rotty** (*Tainted Trees*, `eforest11`) — 4 states
- [ ] Dwarves (`bomber`, `owin`, `glowin`, `smythe`, `dio`) — 4 states each
- [ ] Classic Bosses (`the_wraith`, `shazareth`, `the_dragon`, `the_golem`, `the_zombie`) — 4 states each
- [ ] Remaining 76 combat mobiles in `web/public/data/world.json`
- [x] Background-removal helper script (`scripts/cutout-mob.ps1`) to convert chroma-key mob paintings to clean transparent PNG sprites in `web/public/mobs/`

---

## Feature Backlog

- [x] **Interactive Per-Zone Game Map (Popup Window + Fog-of-War Discovery)**:
  - Small **`🗺 Zone Map`** button inside `Local Map & Exits` (and topbar) opening a scrollable, zoomable, drag-to-pan **per-zone map popup**.
  - **Discovery / Fog-of-War**: Shows **only rooms the player has visited**, with room blocks, names, and `N / S / E / W / U / D` connectors (plus clickable jumps to adjacent explored zones).
  - **Expandable Room Registry & Per-User Location History**: Canonical room keys from `world.json` paired with persistent per-character visited arrays saved in `mud/DATA/player/map_history.json` (auto-grows as new zones/rooms are added).
- [x] Add optional ambient sound effects / subtle weather audio toggle (`web/public/audio.js` — procedural Web Audio rain, storm + lightning-synced thunder, howling blizzard wind, hail ticks, indoor acoustic muffling, crackling hearth/brazier, tavern warmth, and cavern drips)
- [x] Per-room animated light/flicker overlays (`web/public/scene-fx.js` — `object-fit: cover`-locked flickering brazier & pit in `start1`, warm glowing pit in `start2`, roaring hearth & sconces in `haven1`, ship lanterns in `village8`, arcane runes & cottage windows in `blizzard68`, bioluminescence in `valley71`, twinkling crystals in `valley72`)
- [x] Visual mask preview overlay toggle (`Ctrl+Shift+M` / `Alt+M` or `🎭 Mask` button — live mask hatch overlay, 10% image-space coordinate grid, hover `x%/y%` cursor readout, and instant 6-state weather preview buttons)

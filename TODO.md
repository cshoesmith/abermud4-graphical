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

### Completed Rooms (14 / 742)

| Room Key | Title | Flags | Weather Setup | Status |
| :--- | :--- | :--- | :--- | :--- |
| `start1` | The Temple Of Paradise | `Peaceful` | Masked (`masks/start1.png` — south stone doorway) | [x] Done |
| `start2` | The Village Church | `Peaceful` | Masked (`masks/start2.png` — 2 left windows, arched doorway, right window) | [x] Done |
| `village1` | The Village Green | `Outdoors` | Full-frame outdoors | [x] Done |
| `valley24` | Forest Track | `Outdoors` | Full-frame outdoors | [x] Done |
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

### Next Batch — Remaining Temple-to-Village Route (4 Rooms Left)

- [ ] `blizzard79` — **Southern Pass** (`Cold`, `Outdoors`) — full-frame outdoors
- [ ] `blizzard80` — **The End Of The Pass** (`Outdoors`) — full-frame outdoors
- [ ] `blizzard81` — **The Valley** (`Outdoors`) — full-frame outdoors
- [ ] `blizzard82` — **The Humpbacked Bridge** (`Outdoors`) — full-frame outdoors

### Upcoming Village & Surrounding Zones (Indoor Mask Candidates)

- [ ] Village buildings around `village1` (Inn, Pub, Shop, Well, Cottage, etc.) — generate artwork + window/doorway weather masks
- [ ] Valley bridge & stream bank (`valley19`, `blizzard93`, etc.)
- [ ] Classic dungeon/castle zones (Tower, Cave, Moor, Castle, etc.) — mark windowless interiors in `"sheltered"` and mask windowed halls/battlements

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
- [ ] `puff` — **Puff** (*The Village Church*, `start2` — `Peaceful`)
- [ ] `the_bard` — **The Bard** (*Warm Haven*, `haven1` — `Peaceful`)
- [ ] `ela` — **Ela** (*The Hobbit Hole*, `home11` — `Peaceful`)
- [ ] `mannie` — **Mannie** (*Clean Room*, `home20` — `Peaceful`)
- [ ] `chicken` — **Chicken** (*South End Of Bridge*, `valley19` — mortal attackers are squashed by the falling sky; peaceful sprite only)

### Combat-Capable Mobs (4 Sprites Each: `peaceful`, `aggressive`, `injured`, `dead`)
*101 total combat mobiles across all zones (1 completed, 100 remaining):*
- [x] `the_yeti` — **The Yeti** (*The Pass*, `blizzard74`, HP 80) — all 4 states generated & cut out (`web/public/mobs/the_yeti_{peaceful,aggressive,injured,dead}.png`)
- [ ] `seamas` — **Seamas** (*Stream Bank*, `blizzard93`, HP 70) — 4 states
- [ ] `the_piper` — **The Piper** (*Forests Edge*, `valley31`, HP 50) — 4 states
- [ ] `the_butterfly` — **The Butterfly** (*In The Woods*, `blizzard86`) — 4 states
- [ ] `the_fuzzball` — **The Fuzzball** (*Forest*, `forest26`) — 4 states
- [ ] `the_haggis` — **The Haggis** (*The Lair Of The Haggis*, `cave42`, HP 50) — 4 states
- [ ] `rotty` — **Rotty** (*Tainted Trees*, `eforest11`) — 4 states
- [ ] Dwarves (`bomber`, `owin`, `glowin`, `smythe`, `dio`) — 4 states each
- [ ] Classic Bosses (`the_wraith`, `shazareth`, `the_dragon`, `the_golem`, `the_zombie`) — 4 states each
- [ ] Remaining 83 combat mobiles in `web/public/data/world.json`
- [x] Background-removal helper script (`scripts/cutout-mob.ps1`) to convert chroma-key mob paintings to clean transparent PNG sprites in `web/public/mobs/`

---

## Feature Backlog

- [ ] **Interactive Per-Zone Game Map (Popup Window + Fog-of-War Discovery)**:
  - Add a small **`Zone Map`** button inside the `Local Map & Exits` card header that opens a scrollable, zoomable/easy-to-read **per-zone map popup**.
  - **Discovery / Fog-of-War**: Room names are **only shown if the player has visited that room** (unvisited rooms stay hidden or display as unnamed `?` stubs until explored).
  - **Scrollable Zone Layout**: Cleanly lay out each zone's rooms and directional connections (N/S/E/W/U/D + zone-transition markers) with current-room highlight and easy scrolling/panning.
  - **Expandable Room Registry & Per-User Location History**:
    - Maintain a **common room array / canonical room registry** defining all total rooms across zones (designed to expand cleanly as new zones and rooms are added over time).
    - Maintain a persistent **per-user location history array** (tracking every room entry per character) keyed/extensible by canonical room ID/key so existing player exploration histories automatically grow whenever new zones and rooms are added without breaking older saves.
- [ ] Add optional ambient sound effects / subtle weather audio toggle (rain, thunder, howling wind, crackling hearth)
- [ ] Per-room animated light/flicker overlays (e.g., flickering brazier fire in `start1`, warm glowing pit in `start2`)
- [ ] Visual mask preview overlay toggle (dev/wizard shortcut) to verify new PNG masks live in-browser

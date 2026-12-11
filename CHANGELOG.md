# Changelog — AberMUD IV Graphical Edition

All notable features, artwork milestones, server telemetry updates, and deployment changes made to **AberMUD IV Graphical Edition**.

---

## [1.0.0] — Complete Illustrated World, Multiplayer UI & Docker Deployment

### Security Hardening (Ports `6780` & `6715`, C Engine & Docker)
- **Admin Privilege Lockdown** (`mud/DATA/priv/prived`, `docker-entrypoint.sh`): Cleared legacy pre-authorized `prived` names (`Fish`, `Lad`, `Bernie`, `Jaf`, `Hogan`) by default and added optional `ABERMUD_ADMIN_USER` and `ABERMUD_ROOT_PASSWORD` first-boot env vars.
- **Hardened Non-Root Docker Container** (`Dockerfile`, `docker-compose.yml`): Runs as unprivileged `USER abermud` (`UID 10001`) with read-only app/web files, `cap_drop: [ALL]`, `no-new-privileges:true`, `pids_limit: 128`, `mem_limit: 512m`, and localhost-only default binding for plaintext Telnet (`127.0.0.1:6715:6715`).
- **Node HTTP/WebSocket Bridge Hardening** (`bridge/server.mjs`): Added strict `path.resolve()` directory containment, HTTP security headers & CSP, WebSocket `Origin` validation (anti-CSWSH), 16 KB frame/buffer DoS cap, 64 KB GMCP cap, concurrent & per-IP rate limits (`MAX_WS_CONNS`, `MAX_WS_PER_IP`, `MAX_WS_RATE_PER_MIN`), 30-min idle timeout, 3s `/api/world` & `/api/art` caching, and sanitized `/api/health` & error responses.
- **Legacy C Server Hardening** (`mud/abermudd.c`, `mud/mudprog.c`, `mud/maint.c`, `mud/parse.c`, `mud/blib.c`, `mud/GNUmakefile`): Removed blocking `gethostbyaddr()` DNS lookup, added `MAX_CONNS = 64` fork cap, fixed `block[128]` → `block[256]` stack buffer size mismatch in `mudprog.c`, guarded `crypt() == NULL`, replaced `system()` calls in `systat` and `cls`, and compiled with `-O2 -fstack-protector-strong -D_FORTIFY_SOURCE=2 -fPIE -pie`.
- **Client XSS Polish** (`web/public/app.js`): Added single-quote escaping (`'` → `&#39;`) in `escapeXml()`.

### Docker & Clean New-Install Packaging
- **Multi-stage Docker build** (`Dockerfile`, `docker-compose.yml`, `.dockerignore`, `.gitattributes`):
  - Compiles native Linux AberMUD IV binaries (`abermud`, `abermudd`, `generate`, `goaway`) in a Debian builder stage and packages them with Node 22 and the zero-dependency `bridge/server.mjs` + 100% world artwork.
  - Exposes both **port `6780`** (Graphical Web Client & WebSocket) and **port `6715`** (classic Telnet MUD sharing the same live world), with persistent volumes for `/app/mud/DATA/player` and `/app/mud/DATA/logs` and a built-in `/api/health` Docker healthcheck.
  - **`docker-entrypoint.sh`**: Automatically seeds static `promptlist`/`titles` and initializes a clean new-install `uaf_rand`/`user_file` on first boot against empty volumes, refreshes `world_file` cleanly on every start while preserving player accounts, and handles `SIGTERM`/`SIGINT` shutdown cleanly.
- **Fresh-install reset script** (`mud/reset-fresh-install.sh`): Resets any local installation back to a clean new-install state (removes player accounts, clears `map_history.json`, logs, `MSGS`, and `SNOOP`, and recreates a clean uninitialized `Root` Arch-Wizard account with no preset password).
- **Bridge server configurability** (`bridge/server.mjs`): Added `WEB_HOST` (defaults to `127.0.0.1` locally, `0.0.0.0` in Docker), `MAP_HISTORY_PATH`, and graceful signal shutdown.

### Combat, Border Aura & Spells
- **Level- & Inventory-Aware Combat Spell Buttons** (`web/public/app.js`, `styles.css`, `index.html`):
  - Displays a live **On-Scene Combat Spell Dock** below the `⚔ FIGHTING` banner and a **Combat Spells** section inside the opponent's click popover & inspect card whenever actively fighting a mob or player.
  - Implements exact AberMUD IV rules from `mud/magic.c`: **`✨ Missile`**, **`🔥 Fireball`**, **`⚡ Shock`**, **`❄ Frost`** (level 1+, disabled if mortal HP < 10, blocked in `NoMagic` rooms for mortals), with cast-chance tooltips factoring in carried **Powerstones** (`+level%` each).
  - Highlights catalyst-empowered spells with a gold `★` aura when carrying **Sulphur** (`Fireball`), **Lodestone** (`Shock`), or **Wintergreen** (`Frost`).
  - Adds PvP hexes (**`⛓ Cripple`**, **`👁 Blind`**) against players, **`🌩 Zap`** & **`💚 Heal`** for Wizards+ (`level >= 12`), and 1-click **`🧪 Potion`** (`eat potion`) when carrying the Healing Potion.
- **Aggression-Aware Scene Border Hue** (`mud/gmcp.c`, `web/public/app.js`):
  - `gmcp.c` computes per-mob `"aggressive"` using `mobile.c`'s exact `chkfight()` rules (passive levels `0..-199`, undead calmed by carrying the Cross, Yeti deterred by naked flame).
  - **Peaceful rooms** keep the narrow **blue** border hue; **safe non-peaceful rooms** have **no border hue**; rooms with an **aggressive mob present** display the narrow **red** warning hue; **active combat** displays the full heavy pulsing **red** hue.

### Multiplayer Presence, Player Sprites & Messaging
- **Active Users Header Stat & Popout** (`mud/gmcp.c`, `web/public/index.html`, `styles.css`, `app.js`):
  - Live `"users"` telemetry in `gmcp.c` (respecting `seeplayer()` invisibility rules) powering a clickable **`N Active Users`** pill in the header.
  - Opens a clean popout showing **player names only** for mortals (no level-title clutter), and adds each player's **room title & zone code** (`START1`) for **Wizards+** (`level >= 12`), matching classic `user`/`users`.
  - Triggered by clicking the header pill or typing `user` / `users` (with optional name filter); clicking another player prefills `tell <name> `.
- **Level-Coloured Player Icons & Distinct Wizard+ Sprite** (`mud/gmcp.c`, `web/public/app.js`, `styles.css`):
  - Streams player `"level"` in GMCP for visible players on the room stage and Active Users list.
  - Colour-codes mortal players across a 6-tier progression (Silver-Slate → Emerald → Steel Blue → Sapphire Indigo → Amethyst Violet → Rose Crimson) across their in-room sprite, aura glow, nameplate border, examine card, and Active Users dot.
  - Gives **Wizards+** (`level >= 12`) a custom **Wizard sprite** (pointed hat, robes, orb-topped staff across all 4 combat poses: peaceful, aggressive lightning-cast, injured, and dead), in Radiant Gold (**Wizard**), Celestial Cyan-Gold with dashed halo (**Arch-Wizard** `10000+`), and Solar White-Gold with solid radiant halo (**God** `68000+`), plus a `✦` badge in Active Users.
- **Overhead Speech Bubbles, Remote Tell Notifications & Session Messages Inbox** (`web/public/index.html`, `styles.css`, `app.js`):
  - **Same-room `tell` / `say`**: Shows a clean comic-style speech bubble directly above the speaker's sprite (persisting across 2-second GMCP heartbeats for ~6.5–12s based on message length, then fading smoothly).
  - **Remote `tell` / `shout`**: Displays a floating notification toast in the upper-right of the scene (`<Name> tells you: <message>` or `<Name> shouts: <message>`) with level colour, pause-on-hover, and 1-click **Reply**.
  - **Per-Login Session Message Store & `💬 Messages` Header Popout**: Records incoming tells/says/shouts and outgoing tells for the current login session (cleared on logout), with an unread counter badge and quick **Reply** / **Clear** controls.

### Objects, Examine Flow, Maps & Rank-Gated UI
- **100% Object Sprites & Unified Compact Inspect Card** (`scripts/build-object-manifest.mjs`, `scripts/generate-object-sheets.mjs`, `scripts/slice-object-sheet.ps1`, `web/public/objects/*.png`, `web/public/data/object-sprites.json`, `bridge/server.mjs`, `web/public/app.js`):
  - Generated **286 unique transparent PNG object sprites** mapping all **478 / 478** visible & droppable objects in the world.
  - Unified clicking any room/inventory item and typing `examine` / `exam` / `exa` / `ex` / `look at` / `l at` into a single compact **Inspect Card** anchored cleanly to the target, with live MUD examine description updates and no redundant `Examine` button on fixed or carryable cards.
- **Clean Room Icons & Wizard+ Stat/Visibility Gating** (`mud/gmcp.c`, `web/public/app.js`, `styles.css`):
  - Removed `ATK` / `AC` / `FOOD` badges from on-screen room object icons (keeping only `LIT` for visibly burning items).
  - Gated numeric `ATK` / `AC` combat stats in inventory & inspect cards to **Wizards+ (`level >= 12`)**.
  - Enabled **Wizard+ invisible & destroyed room object sight** in `gmcp.c` (with translucent violet dashed styling and `INVIS` / `INVIS · --` badges on screen).
  - Restricted the **🎭 Mask** weather-mask debug button & `Ctrl+Shift+M` / `Alt+M` shortcut to **Arch-Wizard+ (`level >= 10000`)**.
- **Interactive Help & WizHelp Popups** (`bridge/server.mjs` `/api/help`, `web/public/index.html`, `styles.css`, `app.js`):
  - Added **`? Help`** (all logged-in players) and **`✦ WizHelp`** (Wizards+ `level >= 12`, also surfacing Arch-Wizard `help3` at `10000+` and God `help4` at `68000+`) buttons in the terminal header.
  - Parses AberMUD IV's native `help1`–`help4` and `fullhelp` files into the exact classic 2-column grouped table format, with live search/filtering.
  - Clicking any command opens a dedicated **Command Detail & Runner** screen showing official syntax, description, a clickable **Usage Example**, and a pre-filled command input with **Run Command**, **Back**, and **Cancel**.
- **Map Readability & UI Layout Refinements**:
  - Increased font sizes and widened room boxes on both **Local Map & Exits** (`360×148` SVG) and the **Zone Map** popup.
  - Centered room title at top of viewport, moved **Objects in Room** to bottom-left, moved **Sit/Stand** and **Flee!** controls into the **Movement** card, kept the top vitals bar pure read-only status (with `STANCE` indicator), and simplified connection status to **Game Status UP / DOWN**.

### 100% Illustrated World Artwork, Weather Masks & Ambient Audio
- **742 / 742 Rooms across all 32 Zones (`100%`)**: Completed every room painting across Waves 1–5 (`START`, `HAVEN`, `VILLAGE`, `VALLEY`, `BLIZZARD`, `SEA`, `FOREST`, `OPERA`, `EFOREST`, `PIT`, `DEAD`, `MOOR`, `ISLAND`, `OAKTREE`, `CHURCH`, `CASTLE`, `ICECAVE`, `QUARRY`, `CAVE`, `LABYRINTH`, `ORCHOLD`, `CATACOMB`, `LIMBO`, `TREEHOUSE`, `LEDGE`, `DUNGEON`, `TOWER`, `PIRATE`, `WASTE`, `HOME`, `HEAVEN`, `ZORK`) with `742/742 [OK]` audit verification.
- **97 Indoor PNG Weather Masks** + 160 full-frame outdoor rooms + 485 sheltered rooms.
- **106 / 106 Mobiles (`409` transparent PNG sprites)**: All 101 combat mobs (full 4-state `peaceful`, `aggressive`, `injured`, `dead` sets) + all 5 peaceful-only mobs (`the_bard`, `puff`, `chicken`, `ela`, `mannie`).
- **Expanded Ambient Audio & Lighting FX** (`web/public/audio.js`, `web/public/scene-fx.js`): Added tavern voice rumble & clinking glasses, seaside ocean waves & seagulls, stream/underwater ambience, cavern drips, and per-room animated hearth/torch/lantern/arcane flicker overlays across all zones.

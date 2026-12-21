# AberMUD IV — Illustrated Text & Graphical Edition

A modern illustrated graphical & multiplayer web interface built on top of **AberMUD v4.100.4**, pairing classic live MUD gameplay on **port `6715`** with **100% illustrated 1980s fantasy oil-painting room art**, transparent creature & object sprites, dynamic weather & ambient audio, and real-time Telnet GMCP telemetry.

## Highlights
- **100% Illustrated World**: All **742 / 742 rooms** across all **32 zones**, **97 indoor weather-window masks**, **106 creatures** (4-state animated sprites: peaceful, aggressive, injured, dead), and **478 objects** (`286` hand-cut transparent sprites).
- **Live Text + Graphical Play**: Bridges WebSocket sessions directly to the real AberMUD IV TCP server (`6715`), so web players and classic Telnet players share the exact same live multiplayer world.
- **Dynamic Atmosphere**: Live weather particle overlays (rain, storm, snow, blizzard, hail) clipped to doors & windows via PNG weather masks, animated hearth/torch/lantern flickering, aggression-aware room edge hues (blue for Peaceful, clear for safe rooms, narrow red when an aggressive mob is present, pulsing red in combat), and procedural WebAudio ambient soundscapes (wind, rain, tavern chatter & clinking glasses, seaside waves & gulls, crackling hearths, cave drips).
- **Exploration, Combat & Multiplayer UI**: Per-player explored Zone Map (reveals visited rooms only), Local Map & Exits, clickable Movement/Sit-Stand/Flee controls, compact Item & Mob Inspect Cards (clicking or typing `examine`), Active Users header popout (names only for mortals; room locations for Wizards+), level-coloured player icons with distinct Wizard+ sprites, overhead & remote tell speech bubbles with a session Messages inbox, level/inventory-aware Combat Spell buttons (with Sulphur/Lodestone/Wintergreen ★ catalyst highlights & Powerstone cast-% tooltips), and rank-gated Wizard+/Arch-Wizard+ tools (invisible room objects, item `ATK`/`AC` stats, `🎭 Mask` preview).
- **Zero-Dependency Runtime Bridge**: `bridge/server.mjs` uses only built-in Node.js modules — no `npm install` needed to run!

See [ARCHITECTURE.md](ARCHITECTURE.md) for a concise solution & technology summary, [WORKFLOW.md](WORKFLOW.md) for the single-source-of-truth Git + Docker deploy & backup workflow (`npm run ship`, `npm run deploy`, `npm run backup`), [DOCKER.md](DOCKER.md) for the full Docker install, Cloudflare Tunnel, and admin setup guide, [CHANGELOG.md](CHANGELOG.md) for the full list of changes, [TODO.md](TODO.md) for the completed artwork & feature breakdown, and [mud/WIZARD_GUIDE.md](mud/WIZARD_GUIDE.md) for staff flags and rank-gated graphical features.

---

## Quick Start with Docker (Recommended)

Deploy a brand-new, clean AberMUD IV Graphical server in one command:

```bash
docker compose up --build -d
```

Then open **`http://localhost:6780`** in your browser (or connect a classic Telnet client to **`localhost:6715`**).

### Docker Details
- **Ports**:
  - `6780` — Graphical Web Client & WebSocket bridge (`WEB_PORT`)
  - `6715` — Classic Telnet / GMCP AberMUD IV server (`MUD_PORT`)
- **Persistent Volumes**:
  - `abermud_player_data` (`/app/mud/DATA/player`) — player accounts (`uaf_rand`, `user_file`) and per-user explored map history (`map_history.json`)
  - `abermud_logs` (`/app/mud/DATA/logs`) — server logs
- **First-Time Admin Account**:
  - On first boot, the container initializes a clean userbase containing only the uninitialized **`Root`** Arch-Wizard persona (no preset password). Log in as `Root` on first start to set your admin password, or register any new mortal character directly at the login prompt.
- **Standalone Docker Build & Run** (without Compose):
  ```bash
  docker build -t abermud4-graphical .
  docker run -d --name abermud4 \
    -p 6780:6780 -p 6715:6715 \
    -v abermud_player_data:/app/mud/DATA/player \
    -v abermud_logs:/app/mud/DATA/logs \
    abermud4-graphical
  ```
- **Wipe & Start Completely Fresh in Docker**:
  ```bash
  docker compose down -v
  docker compose up --build -d
  ```

---

## Local Development (Linux / WSL2)

### 1. Build & Start the AberMUD IV Server (`6715`)
```bash
cd mud
mkdir -p DATA/logs MSGS DESC SNOOP
make -f GNUmakefile all universe
./start-server.sh
```

To wipe all player accounts, explored map history, and logs back to a **clean new-install state** locally:
```bash
cd mud
./reset-fresh-install.sh
```

### 2. Start the Graphical Web Client & Bridge (`6780`)
```bash
npm start
```
Open **`http://127.0.0.1:6780`** in your browser.

Environment variables (optional):
- `WEB_HOST=127.0.0.1` — Bind address for HTTP/WebSocket bridge (`0.0.0.0` in Docker)
- `WEB_PORT=6780` — HTTP/WebSocket port for the web client
- `MUD_HOST=127.0.0.1` — AberMUD IV server host
- `MUD_PORT=6715` — AberMUD IV Telnet port

---

## Credits & Licensing
- **Original AberMUD / AberMUD IV Authors (1987–1990)**: Alan Cox (*Anarchy*), Richard Acott, Jim Finnis (*White*), Leon Thrane, Chris Samuel, Brian Preble (*Rassilon*), Dave Shewchun (*Anarchy II*), Rich Salz, Charles Hannum (*Mycroft*), Jme, Edheler, Daz, Lorry, Wraistlyn, Tbag, Mortis, Robert Ash, and Atropos.
- **Licensing**: Upstream AberMUD IV code and world data in `mud/` remain under the original **1988 AberMUD Conditions of Distribution (non-commercial)** (see [mud/LICENSE](mud/LICENSE)). New graphical client, WebSocket bridge, Docker setup, and tooling scripts are MIT licensed (`Copyright (c) 2026 cshoesmith`).

# AberMUD IV Graphical Edition — Solution & Technology Summary

A concise architectural overview of **AberMUD IV — Illustrated Graphical Edition** (`https://abermud.online`) and the technologies powering each layer of the stack.

---

## High-Level Architecture

```text
Browser (HTML5 / CSS3 / ES Modules / Canvas / WebAudio / SVG)
   │  HTTPS + encrypted WebSocket (wss://abermud.online/ws)
   ▼
Cloudflare Edge & Zero Trust Tunnel (outbound QUIC, zero open router ports)
   │  http://127.0.0.1:6780 (shared Docker network namespace)
   ▼
Node.js 22 Bridge & Web Server (bridge/server.mjs — zero runtime npm deps)
   │  Localhost TCP 127.0.0.1:6715 (RFC 854 Telnet + GMCP Option 201)
   ▼
AberMUD IV v4.100.4 C Engine (abermudd + abermud)
   │
   └── Persistent Docker Volumes (/app/mud/DATA/player, /app/mud/DATA/logs)
```

---

## 1. Core Game Engine (Classic C + Live Telemetry)
- **AberMUD IV (v4.100.4)** written in **C**, compiled with **GCC** (`-O2 -fstack-protector-strong -D_FORTIFY_SOURCE=2 -fPIE -pie`) inside a multi-stage **Debian Bookworm** Docker builder.
- Runs `abermudd` (TCP Telnet daemon on port `6715`) and `abermud` (game world engine) over a shared live `world_file`, so web players and classic Telnet players share the exact same live multiplayer world.
- **Custom Telnet GMCP Extension (RFC 854 / Option 201)** ([mud/gmcp.c](mud/gmcp.c)): Emits real-time JSON telemetry (room ID/key, live role-aware open & Wizard-only secret exits, character vitals, combat state, aggressive mobs, visible/invisible objects, inventory, weather) invisibly to graphical clients while remaining 100% compatible with classic Telnet clients.

## 2. WebSocket Bridge & Web Server
- **Node.js 22 (zero external runtime dependencies)** ([bridge/server.mjs](bridge/server.mjs)):
  - Lightweight built-in **HTTP static/API server** (`6780`) and **RFC 6455 WebSocket-to-Telnet bridge** translating browser JSON frames ↔ live TCP `6715` Telnet/GMCP streams.
  - Serves `/api/health`, `/api/world`, `/api/art`, and `/api/help` (parsed directly from AberMUD's `mud/DATA/info/help1`–`help4` and `fullhelp`).
  - Automatically injects `?v=<size>-<mtime>` cache-busting tags on room/mob/object/mask art URLs and `index.html` JS/CSS links so Cloudflare and browser caches never serve stale assets after a deploy.
  - Persists per-character explored maps (`map_history.json`) and the global **Suggestions to the Gods** board (`suggestions.json`, with server-enforced GMCP rank permissions for Wizard+ responses and deletion) inside the persistent player data volume.

## 3. Graphical Web Client
- **Vanilla HTML5, CSS3, and ES Modules JavaScript** ([web/public/index.html](web/public/index.html), [web/public/app.js](web/public/app.js), [web/public/styles.css](web/public/styles.css)) — no heavy frontend framework or build bundler required at runtime:
  - **100% Illustrated World**: All **742 / 742** 1980s fantasy oil-painting room scenes, **97** indoor PNG weather masks, **106** 4-state transparent mob sprites, and **286** transparent object sprites generated via **Google Gemini (`@google/genai` / Nano Banana)** and chroma-keyed with custom PowerShell/.NET `System.Drawing` cutout scripts ([scripts/cutout-mob.ps1](scripts/cutout-mob.ps1)).
  - **Dynamic Visual & Audio FX**: **HTML5 Canvas** animated fire/hearth/torch lighting and weather particles ([web/public/scene-fx.js](web/public/scene-fx.js)), CSS alpha-masked indoor rain/snow overlays, and procedural **Web Audio API** ambient soundscapes ([web/public/audio.js](web/public/audio.js)) for wind, rain, tavern chatter/glasses, and coastal waves/gulls.
  - **Interactive RPG HUD & Maps**: **SVG** Local Map and scrollable per-player explored Zone Map, role-aware **MOVEMENT** & **Combat Spell** controls, compact item/mob inspect cards, overhead & remote tell speech bubbles, Active Users popout, interactive **Help / WizHelp** command launcher, and the global **Suggestions** board.

## 4. Containerization, Security & Public Hosting
- **Docker & Docker Compose** ([Dockerfile](Dockerfile), [docker-compose.yml](docker-compose.yml), [docker-compose.cloudflare.yml](docker-compose.cloudflare.yml)):
  - **Hardened non-root runtime**: Unprivileged `USER abermud` (UID `10001`), `cap_drop: [ALL]`, `no-new-privileges`, `pids_limit: 128`, `mem_limit: 512m`, read-only application code, and persistent Docker volumes (`abermud_player_data`, `abermud_logs`) isolated from code rebuilds.
  - **Network & App Defenses**: Localhost-only host port bindings (`127.0.0.1:6780` & `6715`), strict static path containment, `HSTS`, tightened HTTPS `CSP` (`connect-src 'self' wss:`), strict WebSocket `Origin` validation (anti-CSWSH), 16 KB frame cap, per-IP rate limiting, and `CF-Connecting-IP` proxy awareness.
- **Cloudflare DNS & Cloudflare Tunnel (`cloudflare/cloudflared`)**: Provides automatic **HTTPS + `wss://`** on **`https://abermud.online`** over outbound QUIC connections with **zero open home router ports**, sharing the `abermud4` container network namespace (`network_mode: "service:abermud4"`).

## 5. Source Control & Operations Workflow
- **Git & GitHub** (`origin/main`) as the single source of truth for all code, MUD sources, artwork, and docs (see [WORKFLOW.md](WORKFLOW.md) and [DOCKER.md](DOCKER.md)), with `.env`, live player volumes, and `backups/` excluded via `.gitignore` and `.dockerignore`.
- **OneDrive + Node / PowerShell Automation** ([scripts/deploy.mjs](scripts/deploy.mjs), [scripts/update-server.ps1](scripts/update-server.ps1), [scripts/backup-server.ps1](scripts/backup-server.ps1)): Layered `Dockerfile` caching enables ~20-second UI/bridge deploys, one-command player volume backups, and automated `/api/health` verification.

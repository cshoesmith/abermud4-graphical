# AberMUD IV — Illustrated Text & Graphical Edition

A text-and-graphical adventure interface built on top of the **AberMUD v4.100.4** Linux/WSL2 revival, pairing live classic MUD gameplay on **port `6715`** with **1980s fantasy oil-painting room artwork** inspired by Tolkien (*The Lord of the Rings*), classic Sword & Sorcery paperback covers, and Terry Pratchett's comic fantasy.

## Features (Release 1)
- **Live Text + Graphical Play**: Connects directly over WebSocket → TCP port `6715` to the real AberMUD IV server, so web graphical players and classic Telnet port `6715` players share the **exact same live world** in real time.
- **1980s Fantasy Room Illustrations**: Full-bleed oil-painting viewport with smooth crossfade transitions, zone & room HUD, LFLAG atmosphere badges, and live weather detection.
  - Starter illustrated set included: `START1` (*The Temple Of Paradise*), `START2` (*The Village Church* with Puff the Fractal Dragon), `VILLAGE1` (*The Village Green*), and `VALLEY24` (*Forest Track*).
- **World Extractor (`scripts/extract-world.mjs`)**: Parses all **33 zones, 742 rooms, 503 objects, and 106 mobiles** from `mud/DATA/system/` into `web/public/data/world.json`, complete with tailored 1980s fantasy art-direction prompts for every room.
- **Interactive Compass & Local SVG Mini-Map**: Clickable N/E/S/W/U/D compass rose, live local room graph (with ★ badges for illustrated rooms), obvious-exit buttons, and quick action bar.
- **World Atlas & Illustrated Gallery**: Search and browse all 742 rooms across all 33 zones, preview illustrated scenes, and copy ready-to-use 1980s art prompts for unillustrated rooms.
- **Zero-Dependency Bridge**: Runs natively on Node.js 18+ with zero `npm install` required (`bridge/server.mjs`).

## Quick Start

### 1. Ensure AberMUD IV is running on port `6715` (WSL2 Ubuntu / Linux)
```bash
cd mud
mkdir -p DATA/logs MSGS DESC SNOOP
make -f GNUmakefile all universe
./start-server.sh
```
*(Or connect directly to an already-running AberMUD IV server on `127.0.0.1:6715`.)*

### 2. Start the Graphical Web Client & Bridge
```bash
npm start
```
Open **`http://127.0.0.1:6780`** in your browser!

Environment variables (optional):
- `WEB_PORT=6780` — HTTP/WebSocket port for the web client
- `MUD_HOST=127.0.0.1` — AberMUD IV server host
- `MUD_PORT=6715` — AberMUD IV Telnet port

## Adding More Room Artwork
Drop any `.jpg`, `.png`, or `.webp` named after the room key (e.g., `web/public/rooms/village2.jpg`, `web/public/rooms/blizzard82.jpg`, etc.) — `bridge/server.mjs` detects new room artwork live automatically! Run `npm run extract` to refresh the baked `world.json` counts.

## Credits & Licensing
- **Original AberMUD / AberMUD IV Authors (1987–1990)**: Alan Cox (*Anarchy*), Richard Acott, Jim Finnis (*White*), Leon Thrane, Chris Samuel, Brian Preble (*Rassilon*), Dave Shewchun (*Anarchy II*), Rich Salz, Charles Hannum (*Mycroft*), Jme, Edheler, Daz, Lorry, Wraistlyn, Tbag, Mortis, Robert Ash, and Atropos.
- **Licensing**: Upstream AberMUD IV code and world data in `mud/` remain under the original **1988 AberMUD Conditions of Distribution (non-commercial)** (see `mud/LICENSE`). New graphical client, WebSocket bridge, and extractor scripts are MIT licensed (`Copyright (c) 2026 cshoesmith`).

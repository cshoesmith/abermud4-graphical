# Deploying AberMUD IV Graphical Edition with Docker

This guide covers building, running, configuring, backing up, and resetting **AberMUD IV Graphical Edition** in a single self-contained Docker container.

The container runs **both** services together against the same live world:
- **Graphical Web Client & WebSocket Bridge** on port **`6780`**
- **Classic Telnet / GMCP AberMUD IV Server (`abermudd`)** on port **`6715`**

---

## Prerequisites

- **Docker Engine** `24+` (or Docker Desktop on Windows / macOS)
- **Docker Compose v2** (`docker compose version`)
- ~1 GB of free disk space for the build and bundled 100% world artwork (`742` rooms, `97` weather masks, `106` mobs, `286` object sprites)

---

## Quick Start (Docker Compose — Recommended)

```bash
git clone https://github.com/cshoesmith/abermud4-graphical.git
cd abermud4-graphical
docker compose up --build -d
```

Once started:
- Open **`http://localhost:6780`** in your browser for the graphical interface.
- Or connect any classic Telnet MUD client to **`localhost:6715`**.

Check startup logs and health status:
```bash
docker compose logs -f
docker compose ps
```

---

## Standalone Docker Build & Run (Without Compose)

```bash
# Build the image
docker build -t abermud4-graphical .

# Run with persistent named volumes
docker run -d \
  --name abermud4-graphical \
  --restart unless-stopped \
  -p 6780:6780 \
  -p 6715:6715 \
  -v abermud_player_data:/app/mud/DATA/player \
  -v abermud_logs:/app/mud/DATA/logs \
  abermud4-graphical
```

*(You can also use the npm shortcuts `npm run docker:build`, `npm run docker:up`, and `npm run docker:down`.)*

---

## Configuration (Ports & Environment Variables)

Override ports or settings via environment variables or a `.env` file next to `docker-compose.yml`:

| Variable | Default | Description |
| :--- | :--- | :--- |
| `WEB_PORT` | `6780` | Host & container port for the Graphical Web Client / WebSocket bridge |
| `MUD_PORT` | `6715` | Host & container port for classic Telnet / GMCP connections |
| `WEB_HOST` | `0.0.0.0` | Interface the web bridge binds inside the container |
| `MUD_HOST` | `127.0.0.1` | Internal address the web bridge connects to for `abermudd` |
| `MAP_HISTORY_PATH` | `/app/mud/DATA/player/map_history.json` | Path where per-player explored Zone Map history is stored |

Example running the web interface on port `8080`:
```bash
WEB_PORT=8080 docker compose up -d
```

---

## Persistent Data & Volumes

The container defines two persistent volumes so accounts, progress, explored maps, and logs survive container restarts and image rebuilds:

| Volume / Path | Contents |
| :--- | :--- |
| `abermud_player_data` → `/app/mud/DATA/player` | `uaf_rand` (player accounts), `user_file`, `map_history.json` (explored Zone Map per player), `promptlist`, `titles` |
| `abermud_logs` → `/app/mud/DATA/logs` | `syslog`, `socket.log`, and optional monitored-player logs |

On first boot against an empty volume, [docker-entrypoint.sh](docker-entrypoint.sh) automatically:
1. Seeds static `promptlist` and `titles` from `/app/mud/DATA/player.defaults`.
2. Creates a clean `uaf_rand` (containing only the uninitialized `Root` Arch-Wizard account) and empty `user_file`.
3. Builds a fresh `world_file` populated with all rooms, objects, and mobiles.

On subsequent restarts, `world_file` is cleanly refreshed (clearing any stale crashed sessions) while **preserving** all player accounts and explored maps in `/app/mud/DATA/player`.

---

## First-Time Admin Setup (`Root` & `God`)

### 1. Claim the Default `Root` Arch-Wizard Account
On a brand-new install, `Root` (level `10001`, `LVL_ARCHWIZARD`) has **no preset password**. Log in as `Root` immediately after first boot to set your own password.

### 2. Promoting Yourself to `God` (`level 68000`)
To grant full God privileges (see [mud/WIZARD_GUIDE.md](mud/WIZARD_GUIDE.md) for all PFLAGS and rank rules):

1. Replace the legacy default names in `/app/mud/DATA/priv/prived` inside the container (or mount your own `prived` file):
   ```bash
   docker compose exec abermud4 sh -c 'printf "YourAdminName\n" > /app/mud/DATA/priv/prived'
   ```
2. Log in as `YourAdminName` and run:
   ```text
   unveil
   save
   ```
*(Tip: If you rebuild the image frequently, mount a host `./prived:/app/mud/DATA/priv/prived:ro` file in `docker-compose.yml` so your admin list persists across rebuilds.)*

---

## Updating & Rebuilding Without Losing Players

Pull new commits and rebuild — your `abermud_player_data` volume stays intact:

```bash
git pull
docker compose up --build -d
```

---

## Backing Up & Restoring Player Data

### Backup
```bash
docker run --rm \
  -v abermud4-graphical_abermud_player_data:/data \
  -v "$(pwd)":/backup \
  debian:bookworm-slim \
  tar czf /backup/abermud-players-backup.tar.gz -C /data .
```

### Restore
```bash
docker compose down
docker run --rm \
  -v abermud4-graphical_abermud_player_data:/data \
  -v "$(pwd)":/backup \
  debian:bookworm-slim \
  tar xzf /backup/abermud-players-backup.tar.gz -C /data
docker compose up -d
```

*(Run `docker volume ls` to confirm your exact Compose volume name prefix.)*

---

## Wiping to a Brand-New Install State

To delete all player accounts, explored maps, and logs and start completely fresh:

```bash
docker compose down -v
docker compose up --build -d
```

---

## Healthcheck & Troubleshooting

- **Health endpoint**: `http://localhost:6780/api/health` returns `{"ok":true,"mudHost":"127.0.0.1","mudPort":6715}`.
- **World & art manifest check**: `http://localhost:6780/api/world` reports loaded room, mask, mob, and object counts (`742` illustrated rooms, `97` masks, `106` mobs, `286` object sprite files / `478` mapped IDs).
- **Port already in use**: Set `WEB_PORT` or `MUD_PORT` (e.g. `WEB_PORT=6781 MUD_PORT=6716 docker compose up -d`).
- **Cannot connect from another machine on LAN**: Ensure your host firewall allows inbound TCP on `6780` (web UI) and optionally `6715` (Telnet).
- **View live server logs**:
  ```bash
  docker compose logs -f abermud4
  docker compose exec abermud4 tail -n 50 /app/mud/DATA/logs/syslog
  ```

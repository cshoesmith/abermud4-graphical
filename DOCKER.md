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
| `MUD_PORT` | `6715` | Host & container port for classic Telnet / GMCP (bound to `127.0.0.1` by default in Compose) |
| `WEB_HOST` | `0.0.0.0` | Interface the web bridge binds inside the container |
| `MUD_HOST` | `127.0.0.1` | Internal address the web bridge connects to for `abermudd` |
| `MAP_HISTORY_PATH` | `/app/mud/DATA/player/map_history.json` | Path where per-player explored Zone Map history is stored |
| `ALLOWED_ORIGINS` | *(same-host)* | Optional comma-separated WebSocket `Origin` allowlist (e.g. `https://mud.example.com`) |
| `MAX_WS_CONNS` | `40` | Maximum simultaneous WebSocket sessions |
| `MAX_WS_PER_IP` | `6` | Maximum simultaneous WebSocket sessions per client IP |
| `MAX_WS_RATE_PER_MIN` | `20` | Maximum new WebSocket upgrades per IP per minute |
| `ABERMUD_ADMIN_USER` | *(empty)* | Optional character name written to `DATA/priv/prived` so they can run `unveil` |
| `ABERMUD_ROOT_PASSWORD` | *(empty)* | Optional password set on `Root` during first boot (strongly recommended for public deploys!) |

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

### 1. Secure the Default `Root` Arch-Wizard Account
Set `ABERMUD_ROOT_PASSWORD` before first boot so `Root` (level `10001`, `LVL_ARCHWIZARD`) cannot be claimed by another user:
```bash
ABERMUD_ROOT_PASSWORD=YourStrongPassword ABERMUD_ADMIN_USER=YourAdminName docker compose up --build -d
```
*(Note: AberMUD IV truncates passwords to 8 characters in its legacy `crypt()` auth — never reuse a real-world password!)*

### 2. Promoting Yourself to `God` (`level 68000`)
`DATA/priv/prived` ships **empty by default** for security (no legacy pre-authorized names). Set `ABERMUD_ADMIN_USER=YourAdminName` (or write your name into `/app/mud/DATA/priv/prived`), log in as `YourAdminName`, and run:
```text
unveil
save
```
See [mud/WIZARD_GUIDE.md](mud/WIZARD_GUIDE.md) for all PFLAGS and rank rules.

## Security Hardening Built In

- **Non-root least-privilege container**: Runs as unprivileged `USER abermud` (`UID 10001`), with read-only application code (`/app/bridge`, `/app/web`), `cap_drop: [ALL]`, `no-new-privileges:true`, `pids_limit: 128`, and `mem_limit: 512m`.
- **Network & WebSocket defenses**: Strict HTTP directory containment, CSP & security headers, WebSocket `Origin` validation (anti-CSWSH), 16 KB frame/buffer DoS cap, concurrent & per-IP rate limits, `abermudd` 64-connection cap without blocking DNS lookups, and localhost-only default binding for plaintext Telnet (`127.0.0.1:6715:6715`).
- **TLS for Internet Deployments**: For public internet deployments, place port `6780` behind a TLS reverse proxy (Cloudflare Tunnel, Caddy, Nginx, or Traefik) — the web client automatically upgrades WebSockets to `wss://` when served over HTTPS, and `bridge/server.mjs` honors `CF-Connecting-IP`, `X-Forwarded-For`, and `X-Forwarded-Host` from trusted local/Docker proxy hops.

---

## Publishing on a Custom Domain with Cloudflare Tunnel

An optional Compose overlay ([docker-compose.cloudflare.yml](docker-compose.cloudflare.yml)) runs the official `cloudflare/cloudflared` sidecar alongside `abermud4-graphical` — giving you free HTTPS + `wss://` on your own domain with **zero open router ports**:

1. **Create a Tunnel in Cloudflare Zero Trust**:
   - Go to **Cloudflare Zero Trust → Networks → Tunnels → Create a tunnel** (Cloudflared).
   - Name it (e.g. `abermud4`) and copy the **Tunnel Token**.
2. **Route your custom domain**:
   - Under **Routes → Add published application** (or **Public Hostname**), add your hostname (e.g. `mud.yourdomain.com` or apex `yourdomain.com`).
   - Set **Service URL** to **`http://127.0.0.1:6780`** *(the `cloudflared` sidecar uses `network_mode: "service:abermud4"` so `127.0.0.1:6780` reaches the bridge directly and passes Cloudflare's URL validator — WebSockets work automatically!)*.
3. **Set your `.env` file** (gitignored, never committed) next to `docker-compose.yml`:
   ```env
   CLOUDFLARE_TUNNEL_TOKEN=eyJhIjoi...your-token...
   ABERMUD_ROOT_PASSWORD=ChooseAStrong8CharPwd
   ABERMUD_ADMIN_USER=YourAdminName
   ALLOWED_ORIGINS=https://mud.yourdomain.com
   ```
   > **Important:** Set `ABERMUD_ROOT_PASSWORD` (or log in as `Root` locally first) **before** starting the public tunnel so nobody on the internet can claim the default `Root` Arch-Wizard account!
4. **Launch both containers**:
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.cloudflare.yml up -d
   ```
   *(Or `npm run docker:up:cf`.)*
5. Open **`https://mud.yourdomain.com`** — the graphical client automatically connects over encrypted **`wss://mud.yourdomain.com/ws`**, while your local machine can still reach `http://127.0.0.1:6780` and `127.0.0.1:6715`.

---

## Updating & Rebuilding Without Losing Players

See [WORKFLOW.md](WORKFLOW.md) for the full single-source-of-truth Git + Docker pipeline. For day-to-day updates from your local folder, use one command:

```bash
# Syntax-check -> commit & push to GitHub -> rebuild Docker -> verify /api/health
npm run ship -- "Describe your change"

# Or rebuild & verify Docker only (without committing to Git yet)
npm run deploy

# Back up live player accounts & explored maps to ./backups/ (gitignored)
npm run backup
```

Your `abermud_player_data` volume stays intact across all rebuilds, and `Dockerfile` layer caching makes UI/bridge edits rebuild in seconds.

Pulling updates on another machine:

```bash
git pull
npm run deploy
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

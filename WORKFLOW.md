# Development, Git & Docker Deployment Workflow

This guide documents the **single-source-of-truth** workflow for maintaining **AberMUD IV Graphical Edition** across your local folder, GitHub (`origin/main`), and the live Docker + Cloudflare Tunnel deployment (`https://abermud.online`).

---

## 1. The Single-Source-of-Truth Model

There is only **one** place where code, rooms, mobs, and artwork are edited: your local `abermud4-graphical` workspace. Everything else flows **one way** from it:

```text
[1] Local Workspace (Source of Truth — ONLY place you edit)
    abermud4-graphical/
       │
       ├──► [2] GitHub (origin/main)
       │        Code, MUD source, artwork & docs backup/history (`git push`)
       │
       └──► [3] Live Docker Container (`abermud4-graphical` + `abermud4-cloudflared`)
                Built directly from your local workspace (`docker compose ... up --build -d`)
                Serves BOTH http://127.0.0.1:6780 (local) AND https://abermud.online (public)
                   │
                   └── Persistent Docker Volumes (isolated from code & Git!)
                       • abermud_player_data -> /app/mud/DATA/player (accounts, passwords, map_history.json)
                       • abermud_logs        -> /app/mud/DATA/logs   (syslog, socket.log)
```

### What Lives Where

| Asset | Where it lives | Synced to Git? | Preserved across Docker rebuilds? |
| :--- | :--- | :---: | :---: |
| Web UI (`web/public/*.html,css,js`), Bridge (`bridge/server.mjs`), MUD C source (`mud/`), Artwork (`rooms/`, `mobs/`, `objects/`) | Local `abermud4-graphical/` | Yes (`origin/main`) | Rebuilt from local folder |
| Runtime secrets (`CLOUDFLARE_TUNNEL_TOKEN`, `ALLOWED_ORIGINS`, optional `ABERMUD_ROOT_PASSWORD`, `GEMINI_API_KEY`) | Local `.env` (gitignored) | **Never** | Read at container start |
| Live player accounts (`user_file`, `uaf_rand`) & explored Zone Maps (`map_history.json`) | Docker volume `abermud4-graphical_abermud_player_data` | **Never** | **Yes** (volumes persist!) |
| Server logs (`syslog`, `socket.log`) | Docker volume `abermud4-graphical_abermud_logs` | **Never** | **Yes** |
| Player backup archives | Local `backups/*.tar.gz` (gitignored) | **Never** | Outside Docker |
| Old local WSL2 `abermudd` process | **Retired** — do not run or sync | N/A | Replaced by Docker |
| Sibling `../abermud4/` folder (`aber4_linux_revival`) | Reference-only upstream copy | Separate repo | Untouched |

---

## 2. Day-to-Day Recipes

Run all commands from inside `abermud4-graphical/`.

### A. Make a Change and Ship to BOTH GitHub & Live Docker (Recommended)
```bash
npm run ship -- "Short description of your change"
```
What `scripts/deploy.mjs --commit` automatically does in one step:
1. **Syntax-checks** `bridge/server.mjs` and `web/public/*.js` (aborts before committing or restarting if there's a typo).
2. **Commits & pushes** your changes to GitHub (`origin/main`) with a guard that refuses to commit `.env` or `backups/`.
3. **Rebuilds & restarts Docker** (`docker-compose.yml` + `docker-compose.cloudflare.yml` automatically whenever `.env` has `CLOUDFLARE_TUNNEL_TOKEN`) while keeping all player accounts and maps intact.
4. **Verifies live health** on both `http://127.0.0.1:6780/api/health` and your public Cloudflare origin (`https://abermud.online/api/health`).

### B. Test a Work-in-Progress Change in Docker (Without Pushing to Git Yet)
```bash
npm run deploy
```
Rebuilds & restarts the live Docker container from your local working tree, prints a reminder if Git has uncommitted/unpushed changes, and checks `/api/health`.
- To deploy **local-only** Docker without the Cloudflare Tunnel sidecar:
  ```bash
  npm run deploy:local
  ```

### C. Back Up Live Player Data (Accounts + Explored Maps)
Since live player data lives in Docker volumes (not Git), run a quick backup periodically or before big MUD C-engine changes:
```bash
npm run backup
```
Creates a gitignored tarball in `backups/abermud-players-YYYYMMDD-HHMMSS.tar.gz` and prints the exact one-line restore command.

### D. Roll Back a Bad Change
```bash
git revert HEAD
git push origin main
npm run deploy
```

### E. Sync onto Another Machine
```bash
git pull origin main
# Ensure local .env is present on that machine
npm run deploy
```

---

## 3. Why Small Changes Deploy Fast (Dockerfile Layer Strategy)

`Dockerfile` Stage 2 (`runtime`) is intentionally layered from **largest / least-frequently-changed** down to **smallest / most-frequently-changed**:

1. **Compiled C MUD server (`/app/mud`) & ownership** — only rebuilt if files under `mud/` change.
2. **Large static artwork folders** (`web/public/rooms`, `mobs`, `objects`, `data`) & `extract-world.mjs` — cached across all UI and bridge code edits.
3. **Entrypoint & small JS/CSS/HTML files** (`web/public/*.{html,css,js}` and `bridge/`) — copied **last**.

**Result:**
- Editing UI (`app.js`, `styles.css`, `index.html`, `audio.js`, `scene-fx.js`) or `bridge/server.mjs` reuses the cached MUD + artwork layers and finishes in **seconds** instead of recompiling C and recopying hundreds of megabytes of artwork.
- Editing `mud/` (C code, rooms, objects, mobiles) automatically triggers a clean native C rebuild and refreshes `world.json` while preserving player volumes.

> **Maintainer rule:** Keep `COPY web/public/*.html ...` and `COPY bridge /app/bridge` at the very bottom of `Dockerfile` so small edits stay fast.

---

## 4. Guardrails for Future Contributors & AI Agents

1. **Never commit secrets or live player data**: `.env`, `backups/`, `mud/DATA/player/user_file`, `uaf_rand`, and `map_history.json` are excluded in both `.gitignore` and `.dockerignore`.
2. **Never run `docker compose down -v` against production** unless you intentionally want to wipe all player accounts and maps (always run `npm run backup` first).
3. **Expect a brief (~3–5s) player reconnect on deploy**: Recreating `abermud4-graphical` disconnects active WebSocket/Telnet sessions while `abermudd` restarts; all saved character progress and explored maps remain intact in the `abermud_player_data` volume.
4. **Keep `cloudflared` sharing `abermud4`'s network**: `docker-compose.cloudflare.yml` sets `network_mode: "service:abermud4"`, allowing Cloudflare Tunnel routes to target either `http://abermud4:6780` or `http://127.0.0.1:6780` with `CF-Connecting-IP` trusted by `bridge/server.mjs`.
5. **Security checks after bridge/proxy changes**: Confirm `http://abermud.online` redirects `301` → `https://abermud.online`, `Strict-Transport-Security` + tightened `CSP` (`connect-src 'self' wss:`) are present, and `wss://abermud.online/ws` rejects missing or foreign `Origin` headers.

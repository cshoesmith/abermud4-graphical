# syntax=docker/dockerfile:1

# ==============================================================================
# Stage 1: Compile AberMUD IV C server (abermud, abermudd, generate, world data)
# ==============================================================================
FROM debian:bookworm-slim AS mud-builder

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    gawk \
    gcc \
    libc6-dev \
    libcrypt-dev \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app/mud
COPY mud/ /app/mud/

# Strip any Windows CRLF from shell scripts & data files, compile clean native binaries
RUN find /app/mud -maxdepth 1 -type f \( -name "*.sh" -o -name "Up" \) -exec sed -i 's/\r$//' {} + \
  && chmod +x /app/mud/Up /app/mud/*.sh 2>/dev/null || true \
  && mkdir -p DATA/player DATA/logs MSGS DESC SNOOP \
  && make -f GNUmakefile all universe \
  # Keep static player defaults for seeding empty mounted Docker volumes,
  # and strip runtime player/world files so the image ships in clean new-install state.
  && mkdir -p DATA/player.defaults \
  && cp DATA/player/promptlist DATA/player/titles DATA/player.defaults/ \
  && rm -f \
       DATA/player/uaf_rand DATA/player/uaf_rand.bak \
       DATA/player/user_file DATA/player/user_file.b DATA/player/user_file.bak \
       DATA/player/map_history.json \
       world_file \
       *.o \
       DATA/logs/syslog DATA/logs/socket.log

# ==============================================================================
# Stage 2: Hardened non-root runtime (Node 22 + AberMUD IV + 100% Artwork)
# Layer order is optimized so small UI/bridge edits reuse cached MUD & artwork layers (~5s rebuilds).
# ==============================================================================
FROM node:22-bookworm-slim AS runtime

RUN apt-get update && apt-get install -y --no-install-recommends \
    libcrypt1 \
  && rm -rf /var/lib/apt/lists/* \
  && groupadd --gid 10001 --system abermud \
  && useradd --uid 10001 --gid 10001 --system --no-create-home --shell /usr/sbin/nologin abermud

WORKDIR /app

# 1. Compiled MUD server & writable runtime tree (only invalidated when mud/ changes)
COPY --from=mud-builder /app/mud /app/mud
RUN chmod 0755 /app/mud/Up /app/mud/reset-fresh-install.sh \
  && chmod -R u+rwX /app/mud \
  && chown -R abermud:abermud /app/mud

# 2. Large static artwork & world data (root-owned / read-only to abermud; cached across JS/CSS edits)
COPY web/public/rooms /app/web/public/rooms
COPY web/public/mobs /app/web/public/mobs
COPY web/public/objects /app/web/public/objects
COPY web/public/data /app/web/public/data
COPY scripts/extract-world.mjs /app/scripts/extract-world.mjs
RUN node /app/scripts/extract-world.mjs

# 3. Entrypoint & small frequently-edited web/bridge code LAST for fast incremental deploys
COPY package.json /app/package.json
COPY docker-entrypoint.sh /app/docker-entrypoint.sh
RUN sed -i 's/\r$//' /app/docker-entrypoint.sh \
  && chmod 0755 /app/docker-entrypoint.sh
COPY web/public/*.html web/public/*.css web/public/*.js /app/web/public/
COPY bridge /app/bridge

ENV TERM=xterm-256color \
    WEB_HOST=0.0.0.0 \
    WEB_PORT=6780 \
    MUD_HOST=127.0.0.1 \
    MUD_PORT=6715

# 6780: Graphical Web Client & WebSocket Bridge
# 6715: Classic Telnet AberMUD IV Server (shared live world!)
EXPOSE 6780 6715

# Persist player accounts, map history, and server logs across container rebuilds
VOLUME ["/app/mud/DATA/player", "/app/mud/DATA/logs"]

USER abermud

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.WEB_PORT || 6780) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

ENTRYPOINT ["/app/docker-entrypoint.sh"]

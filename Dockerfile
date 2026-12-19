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
# ==============================================================================
FROM node:22-bookworm-slim AS runtime

RUN apt-get update && apt-get install -y --no-install-recommends \
    libcrypt1 \
  && rm -rf /var/lib/apt/lists/* \
  && groupadd --gid 10001 --system abermud \
  && useradd --uid 10001 --gid 10001 --system --no-create-home --shell /usr/sbin/nologin abermud

WORKDIR /app

# Keep application code & static web assets root-owned (read-only to abermud)
# Copy large static artwork before small JS files to maximize layer caching
COPY package.json /app/package.json
COPY web /app/web
COPY bridge /app/bridge
COPY scripts/extract-world.mjs /app/scripts/extract-world.mjs
COPY docker-entrypoint.sh /app/docker-entrypoint.sh
COPY --from=mud-builder /app/mud /app/mud

# Normalize entrypoint line endings, refresh world.json, and restrict write ownership to /app/mud
RUN sed -i 's/\r$//' /app/docker-entrypoint.sh \
  && chmod 0755 /app/docker-entrypoint.sh /app/mud/Up /app/mud/reset-fresh-install.sh \
  && node /app/scripts/extract-world.mjs \
  && chmod -R u+rwX /app/mud \
  && chown -R abermud:abermud /app/mud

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

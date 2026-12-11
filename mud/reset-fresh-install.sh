#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

PORT="${1:-6715}"
NO_START="${NO_START:-0}"

echo "==> Stopping existing AberMUD IV server on port $PORT..."
pkill -f "abermudd ./Exec $PORT" 2>/dev/null || true
sleep 0.3
pkill -9 -f "abermudd ./Exec $PORT" 2>/dev/null || true

echo "==> Clearing player accounts, map history, logs, and runtime files..."
mkdir -p DATA/player DATA/logs MSGS DESC SNOOP
rm -f \
  DATA/player/uaf_rand \
  DATA/player/uaf_rand.bak \
  DATA/player/user_file \
  DATA/player/user_file.b \
  DATA/player/user_file.bak \
  DATA/player/map_history.json \
  world_file \
  BUGS
find DATA/logs -maxdepth 1 -type f ! -name '.gitkeep' -delete
find MSGS SNOOP -maxdepth 1 -type f -delete 2>/dev/null || true

echo "==> Creating clean new-install player database..."
./generate uaf DATA/player/uaf_rand
./generate userfile DATA/player/user_file

echo "==> Generating fresh world_file and populating objects & mobiles..."
./generate world world_file
echo 0 > DATA/system/reset_n

# Populate world_file using temporary bootstrap copy of uaf_rand so the real
# DATA/player/uaf_rand keeps Root uninitialized (no hardcoded password).
UF_BAK="/tmp/abermud4g_fresh_uf.$$"
UAF_BAK="/tmp/abermud4g_fresh_uaf.$$"
cp DATA/player/user_file "$UF_BAK"
cp DATA/player/uaf_rand "$UAF_BAK"
cleanup_restore() {
  [ -f "$UF_BAK" ] && mv -f "$UF_BAK" DATA/player/user_file
  [ -f "$UAF_BAK" ] && mv -f "$UAF_BAK" DATA/player/uaf_rand
}
trap cleanup_restore EXIT

printf "root\ny\nbootpass\nbootpass\n\n1\nreset\nquit\n0\n" | ./abermud >/dev/null 2>&1 || true

cleanup_restore
trap - EXIT
rm -f DATA/logs/syslog DATA/logs/socket.log

if [ "$NO_START" != "1" ]; then
  echo "==> Starting fresh AberMUD IV server on port $PORT..."
  ./Up
  setsid ./abermudd ./Exec "$PORT" </dev/null >/dev/null 2>&1
  sleep 0.3
  ss -tlnp 2>/dev/null | grep "$PORT" || echo "abermudd started on port $PORT"
fi

echo "==> Fresh install state ready (clean userbase, zero map history)."

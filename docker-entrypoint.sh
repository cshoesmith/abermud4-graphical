#!/usr/bin/env bash
set -euo pipefail

MUD_DIR="/app/mud"
MUD_PORT="${MUD_PORT:-6715}"
PLAYER_DIR="${MUD_DIR}/DATA/player"
DEFAULTS_DIR="${MUD_DIR}/DATA/player.defaults"

mkdir -p "${PLAYER_DIR}" "${MUD_DIR}/DATA/logs" "${MUD_DIR}/MSGS" "${MUD_DIR}/DESC" "${MUD_DIR}/SNOOP"

# Seed static player configuration files into mounted volumes if missing
for f in promptlist titles; do
  if [ ! -f "${PLAYER_DIR}/${f}" ] && [ -f "${DEFAULTS_DIR}/${f}" ]; then
    cp "${DEFAULTS_DIR}/${f}" "${PLAYER_DIR}/${f}"
  fi
done

cd "${MUD_DIR}"

# Optional host-configured God candidate (DATA/priv/prived is empty by default)
if [ -n "${ABERMUD_ADMIN_USER:-}" ]; then
  printf "%s\n" "${ABERMUD_ADMIN_USER}" > "${MUD_DIR}/DATA/priv/prived"
  echo "==> Configured admin privilege entry in DATA/priv/prived."
fi

# Fresh install initialization when player database does not exist yet
FIRST_BOOT=0
if [ ! -f "${PLAYER_DIR}/uaf_rand" ]; then
  echo "==> First boot: creating clean AberMUD IV player database..."
  ./generate uaf "${PLAYER_DIR}/uaf_rand"
  FIRST_BOOT=1
fi

if [ ! -f "${PLAYER_DIR}/user_file" ]; then
  echo "==> First boot: creating clean AberMUD IV user_file..."
  ./generate userfile "${PLAYER_DIR}/user_file"
  FIRST_BOOT=1
fi

# Always initialize a fresh world_file on container startup (clears stale slots)
# while preserving existing player accounts in DATA/player/.
echo "==> Populating live world_file (objects & mobiles)..."
./generate world world_file
echo 0 > DATA/system/reset_n

if [ "${FIRST_BOOT}" = "1" ] && [ -n "${ABERMUD_ROOT_PASSWORD:-}" ]; then
  echo "==> Securing default Root Arch-Wizard account with configured ABERMUD_ROOT_PASSWORD..."
  printf "root\ny\n%s\n%s\n\n1\nreset\nquit\n0\n" "${ABERMUD_ROOT_PASSWORD}" "${ABERMUD_ROOT_PASSWORD}" | ./abermud >/dev/null 2>&1 || true
else
  if [ "${FIRST_BOOT}" = "1" ]; then
    echo "==> Notice: ABERMUD_ROOT_PASSWORD not set — log in as Root promptly to claim it."
  fi
  UF_BAK="/tmp/abermud_uf.$$"
  UAF_BAK="/tmp/abermud_uaf.$$"
  cp "${PLAYER_DIR}/user_file" "${UF_BAK}"
  cp "${PLAYER_DIR}/uaf_rand" "${UAF_BAK}"
  cleanup_restore() {
    [ -f "${UF_BAK}" ] && mv -f "${UF_BAK}" "${PLAYER_DIR}/user_file"
    [ -f "${UAF_BAK}" ] && mv -f "${UAF_BAK}" "${PLAYER_DIR}/uaf_rand"
  }
  trap cleanup_restore EXIT

  ./generate userfile "${PLAYER_DIR}/user_file"
  ./generate uaf "${PLAYER_DIR}/uaf_rand"
  printf "root\ny\nbootpass\nbootpass\n\n1\nreset\nquit\n0\n" | ./abermud >/dev/null 2>&1 || true

  cleanup_restore
  trap - EXIT
fi

# Start AberMUD IV Telnet/GMCP daemon (abermudd forks itself into background)
./Up
echo "==> Starting AberMUD IV daemon (abermudd) on port ${MUD_PORT}..."
./abermudd ./Exec "${MUD_PORT}"

shutdown_all() {
  echo "==> Shutting down AberMUD IV Graphical Edition..."
  kill -TERM "${BRIDGE_PID:-}" 2>/dev/null || true
  for pid_dir in /proc/[0-9]*; do
    if [ -r "${pid_dir}/comm" ] && [ "$(cat "${pid_dir}/comm" 2>/dev/null)" = "abermudd" ]; then
      kill -TERM "${pid_dir#/proc/}" 2>/dev/null || true
    fi
  done
  wait "${BRIDGE_PID:-}" 2>/dev/null || true
  exit 0
}
trap shutdown_all SIGTERM SIGINT

sleep 0.4
echo "==> Starting Graphical Web Bridge on http://${WEB_HOST:-0.0.0.0}:${WEB_PORT:-6780}..."
cd /app
node /app/bridge/server.mjs &
BRIDGE_PID=$!

wait "${BRIDGE_PID}"
EXIT_CODE=$?
shutdown_all
exit "${EXIT_CODE}"

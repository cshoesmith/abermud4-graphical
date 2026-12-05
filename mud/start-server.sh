#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

echo "==> Stopping existing AberMUD 4 server and sessions..."
pkill -x abermudd 2>/dev/null || true
pkill -x Exec 2>/dev/null || true
pkill -x abermud 2>/dev/null || true
sleep 0.3
pkill -9 -x abermudd 2>/dev/null || true
pkill -9 -x Exec 2>/dev/null || true
pkill -9 -x abermud 2>/dev/null || true

echo "==> Refreshing world_file (clearing any stale player slots)..."
./generate world world_file
echo 0 > DATA/system/reset_n

echo "==> Populating world (objects & mobiles) while preserving player accounts..."
UF_BAK="/tmp/abermud4_user_file.$$"
UAF_BAK="/tmp/abermud4_uaf_rand.$$"
cp DATA/player/user_file "$UF_BAK"
cp DATA/player/uaf_rand "$UAF_BAK"
cleanup_restore() {
  [ -f "$UF_BAK" ] && mv -f "$UF_BAK" DATA/player/user_file
  [ -f "$UAF_BAK" ] && mv -f "$UAF_BAK" DATA/player/uaf_rand
}
trap cleanup_restore EXIT

./generate userfile DATA/player/user_file
./generate uaf DATA/player/uaf_rand
printf "root\ny\nbootpass\nbootpass\n\n1\nreset\nquit\n0\n" | ./abermud >/dev/null 2>&1 || true

cleanup_restore
trap - EXIT

echo "==> Starting abermudd on port 6715..."
./Up
setsid ./abermudd ./Exec 6715 </dev/null >/dev/null 2>&1
sleep 0.3
ss -tlnp | grep 6715 || echo "abermudd started on port 6715"

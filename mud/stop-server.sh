#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
./Down
pkill -x abermudd 2>/dev/null || true
echo "abermudd stopped"

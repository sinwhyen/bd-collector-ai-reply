#!/bin/zsh
set -eu
cd -- "$(dirname -- "$0")"
export BD_ENV_DIR="../BD监控-0.9.45"
export PORT=8788
export BD_MONITOR_ROOT="$PWD"
exec "/Users/yunfankuajing/.nvm/versions/node/v24.21.0/bin/node" bd-monitor-server.js

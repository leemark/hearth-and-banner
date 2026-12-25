#!/bin/bash
ROOT="$(cd "$(dirname "$0")/../.." && (pwd -W 2>/dev/null || pwd))"
# shot.sh scene,map,seed out.png [w,h] [dpr]
P=$(mktemp -d); "/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --use-angle=d3d11 --ignore-gpu-blocklist --enable-gpu-rasterization --user-data-dir="$(cygpath -w $P)" --no-first-run --hide-scrollbars --allow-file-access-from-files --force-device-scale-factor=${4:-1} --window-size=${3:-1400,850} --screenshot="$(cygpath -w "$2")" --virtual-time-budget=3000 "file:///$ROOT/test/view/index.html#$1" 2>&1 | tail -1
rm -rf "$P"

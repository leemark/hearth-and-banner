#!/bin/sh
ROOT="$(cd "$(dirname "$0")/../.." && (pwd -W 2>/dev/null || pwd))"
# usage: shot.sh out.png "query" [WxH]
timeout 40 "C:/Program Files/Google/Chrome/Application/chrome.exe" --headless --disable-gpu --hide-scrollbars --allow-file-access-from-files --user-data-dir="$LOCALAPPDATA/Temp/hb-bld-chrome-$$" --window-size=${3:-1800,1500} --screenshot="$1" "file:///$ROOT/test/buildings/sheet.html?$2" 2>&1 | tail -1

#!/bin/sh
# shot.sh name "query" [w h]
D="$(cd "$(dirname "$0")" && (pwd -W 2>/dev/null || pwd))"; W=${3:-1600}; H=${4:-1000}
"/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --timeout=20000 --disable-gpu --hide-scrollbars --user-data-dir="$(cygpath -w "$TMPDIR/hbu" 2>/dev/null || echo C:/Windows/Temp/hbu)-$1" --allow-file-access-from-files --window-size=$W,$H --screenshot="$D/$1.png" "file:///$D/sheet.html?$2&w=$W&h=$H" 2>&1 | grep -v -i "devtools\|written" | head -5

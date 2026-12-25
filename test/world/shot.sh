ROOT="$(cd "$(dirname "$0")/../.." && (pwd -W 2>/dev/null || pwd))"
# usage: shot.sh out.png "query" [w,h]
"/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --disable-gpu --hide-scrollbars --user-data-dir="$(cygpath -w "$(dirname "$1")")\\chrome-world-$$" --window-size=${3:-1400,900} --screenshot="$(cygpath -w "$1")" "file:///$ROOT/test/world/page.html?$2" >/dev/null 2>&1

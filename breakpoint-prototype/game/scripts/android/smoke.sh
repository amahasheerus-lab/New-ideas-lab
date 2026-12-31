#!/usr/bin/env bash
# One of the Android apps on an emulator, in CI (.github/workflows/android-test-app.yml):
# install it, start it, and check it through the WebView's DevTools protocol (cdp-check.mjs):
# the test app's first screen and the start of a session, or the game app's sites and title.
# Writes two screenshots and the log, named for the app.
#   bash smoke.sh <apk dir> [playtest|game]
set -euo pipefail
APK=$(ls "${1:-apk}"/*.apk | head -1)
MODE=${2:-playtest}
if [ "$MODE" = game ]; then PKG=breakpoint.game; OUT=smoke-game; else PKG=breakpoint.playtest; OUT=smoke; fi
adb wait-for-device
adb install -r "$APK"
adb logcat -c
# Both apps run the one activity class, named for the project's namespace (breakpoint.playtest), not the app id.
adb shell am start -W -n "$PKG/breakpoint.playtest.MainActivity"
sleep 12
adb exec-out screencap -p > "$OUT-setup.png" || true
PID=$(adb shell pidof "$PKG" | tr -d '\r')
if [ -z "$PID" ]; then echo "::error title=Android smoke::the app is not running"; exit 1; fi
SOCK=$(adb shell cat /proc/net/unix | tr -d '\r' | grep -o "webview_devtools_remote_$PID" | head -1 || true)
if [ -z "$SOCK" ]; then echo "::error title=Android smoke::no WebView DevTools socket for pid $PID"; exit 1; fi
adb forward tcp:9222 "localabstract:$SOCK"
node "$(dirname "$0")/cdp-check.mjs" 9222 "$MODE"
sleep 2
adb exec-out screencap -p > "$OUT-title.png" || true
adb logcat -d > "$OUT-logcat.txt" || true
if grep -E "Capacitor/Console|chromium" "$OUT-logcat.txt" | grep -iq "uncaught"; then
  grep -E "Capacitor/Console|chromium" "$OUT-logcat.txt" | grep -i "uncaught" | head -5 | sed 's/^/::error title=Android smoke (logcat)::/'
  exit 1
fi
echo "::notice title=Android smoke::no uncaught error in the log"

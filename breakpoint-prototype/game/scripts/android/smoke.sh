#!/usr/bin/env bash
# The Android test app on an emulator, in CI (.github/workflows/android-test-app.yml):
# install it, start it, and check its first screen and the start of a session through
# the WebView's DevTools protocol (cdp-check.mjs). Writes two screenshots and the log.
set -euo pipefail
APK=$(ls "${1:-apk}"/*.apk | head -1)
PKG=breakpoint.playtest
adb wait-for-device
adb install -r "$APK"
adb logcat -c
adb shell am start -W -n "$PKG/.MainActivity"
sleep 12
adb exec-out screencap -p > smoke-setup.png || true
PID=$(adb shell pidof "$PKG" | tr -d '\r')
if [ -z "$PID" ]; then echo "::error title=Android smoke::the app is not running"; exit 1; fi
SOCK=$(adb shell cat /proc/net/unix | tr -d '\r' | grep -o "webview_devtools_remote_$PID" | head -1 || true)
if [ -z "$SOCK" ]; then echo "::error title=Android smoke::no WebView DevTools socket for pid $PID"; exit 1; fi
adb forward tcp:9222 "localabstract:$SOCK"
node "$(dirname "$0")/cdp-check.mjs" 9222
sleep 2
adb exec-out screencap -p > smoke-title.png || true
adb logcat -d > smoke-logcat.txt || true
if grep -E "Capacitor/Console|chromium" smoke-logcat.txt | grep -iq "uncaught"; then
  grep -E "Capacitor/Console|chromium" smoke-logcat.txt | grep -i "uncaught" | head -5 | sed 's/^/::error title=Android smoke (logcat)::/'
  exit 1
fi
echo "::notice title=Android smoke::no uncaught error in the log"

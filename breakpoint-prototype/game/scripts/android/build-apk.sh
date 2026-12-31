#!/usr/bin/env bash
# One of the two Android apps as a debug APK, into out-apk/ (PLAN.md items 17 and 18):
#   bash scripts/android/build-apk.sh playtest   the remote playtest app, BREAKPOINT test: the count build's four sites
#   bash scripts/android/build-apk.sh game       the game, BREAKPOINT: every site, stars kept on the phone
# Needs Node 24 (the Capacitor CLI), a JDK 21 and an Android SDK (ANDROID_HOME). Run from anywhere.
set -euo pipefail
cd "$(dirname "$0")/../.."
APP=${1:-}
case "$APP" in
  playtest) npm run build:android; NAME=breakpoint-test ;;
  game) npm run build:app; NAME=breakpoint-game ;;
  *) echo "usage: build-apk.sh playtest|game" >&2; exit 2 ;;
esac
BP_APP=$APP npx cap sync android
(cd android && ./gradlew --no-daemon assembleDebug -PbpApp="$APP" -PbpCommit="$(git rev-parse --short=7 HEAD)" -PbpBuildNo="$(git rev-list --count HEAD)")
mkdir -p out-apk
OUT="out-apk/$NAME-$(git rev-parse --short=7 HEAD).apk"
cp android/app/build/outputs/apk/debug/app-debug.apk "$OUT"
ls -la "$OUT"

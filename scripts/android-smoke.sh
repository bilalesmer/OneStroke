#!/usr/bin/env bash
# Installs the debug app on the running emulator, plays the first level and checks it was saved
set -euo pipefail
APP=io.github.bilalesmer.onestroke
mkdir -p shots
shot() { adb exec-out screencap -p > "shots/$1.png"; }
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb logcat -c
adb shell am start -W -n "$APP/.MainActivity"
sleep 12; shot 1-home
node scripts/android-play.mjs
adb shell input keyevent BACK; sleep 2; shot 4-back-to-list
adb shell pidof "$APP" > /dev/null || { echo "App is not running after Back"; exit 1; }
adb shell am force-stop "$APP"; adb shell am start -W -n "$APP/.MainActivity"; sleep 6; shot 5-reopened
node scripts/android-play.mjs --check-saved
adb logcat -d | grep -E "Capacitor/Console|AndroidRuntime" | tail -20 || true
! adb logcat -d | grep -E "FATAL EXCEPTION|Uncaught"

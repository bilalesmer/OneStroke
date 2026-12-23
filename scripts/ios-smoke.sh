#!/usr/bin/env bash
# Opens the app on an iPhone simulator, in English and in Turkish, and takes screenshots
set -euo pipefail
APP=io.github.bilalesmer.onestroke
mkdir -p shots
UDID=$(xcrun simctl list devices available -j | node -e '
  const all=Object.entries(JSON.parse(require("fs").readFileSync(0)).devices).filter(([k])=>k.includes("iOS")).sort(([a],[b])=>a.localeCompare(b,"en",{numeric:true})).flatMap(([,d])=>d).filter(d=>d.name.startsWith("iPhone"));
  console.error("Using",all.at(-1).name);console.log(all.at(-1).udid)')
xcrun simctl boot "$UDID"; xcrun simctl bootstatus "$UDID" -b
xcrun simctl install "$UDID" build/Build/Products/Debug-iphonesimulator/App.app
for lang in en tr; do
  xcrun simctl launch --terminate-running-process "$UDID" "$APP" -AppleLanguages "($lang)"
  sleep 15
  running=$(xcrun simctl spawn "$UDID" launchctl list)
  [[ "$running" == *"$APP"* ]] || { echo "App is not running"; exit 1; }
  xcrun simctl io "$UDID" screenshot "shots/home-$lang.png"
done

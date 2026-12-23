#!/usr/bin/env bash
# CI only: install the APK on the emulator and capture each person's screens. Keeps going past a failed flow; logs errors only.
out="$PWD/apps/mobile/e2e/screens/out"; rm -rf "$out"; mkdir -p "$out"
adb install -r apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk >/dev/null
export PATH="$HOME/.maestro/bin:$PATH"
cd "$out" || exit 1
# flow : picture name : phone : the client opened (sample-server.js)
for p in broker:broker-ar:01000000001:1 broker:broker-en:01000000002:5 role:empty:01000000009: role:team-lead:01000000021: role:manager:01000000014: role:owner:01000000015: role:data-entry:01000000022:; do
  IFS=: read -r flow name phone lead <<< "$p"
  maestro test -e NAME="$name" -e PHONE="$phone" -e LEAD="$lead" --test-output-dir "/tmp/shots/$name" "../$flow.yaml" > "/tmp/$name.log" 2>&1 || { echo "== $name failed"; grep -iE "fail|error|not found" "/tmp/$name.log" | tail -5; } >> errors.txt
  { echo "== $name skipped steps"; grep -E "WARNED|FAILED" "/tmp/$name.log" | head -12; } >> errors.txt
done
# Maestro decides where takeScreenshot lands, so collect from every place it uses.
find "$HOME/.maestro" /tmp/shots .. -name '*-[0-9][0-9]-*.png' -not -path "$out/*" -exec cp -f {} "$out/" \;
# Small enough to look at quickly.
command -v mogrify > /dev/null && mogrify -resize 540x "$out"/*.png
adb logcat -d '*:E' | grep -iE "ReactNativeJS|FATAL EXCEPTION" | cut -c1-200 | tail -20 >> errors.txt
exit 0

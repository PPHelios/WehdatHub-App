#!/usr/bin/env bash
# CI only: install the APK on the emulator and capture each flow. Keeps going past a failed flow; logs errors only.
out="$PWD/apps/mobile/e2e/screens/out"; rm -rf "$out"; mkdir -p "$out"
adb install -r apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk >/dev/null
export PATH="$HOME/.maestro/bin:$PATH"
cd "$out" || exit 1
for f in broker owner; do
  maestro test --test-output-dir "/tmp/shots/$f" "../$f.yaml" > "/tmp/$f.log" 2>&1 || { echo "== $f failed" >> errors.txt; grep -iE "fail|error|not found|WARN" "/tmp/$f.log" | tail -15 >> errors.txt; }
done
# Maestro decides where takeScreenshot lands, so collect from every place it uses.
find "$HOME/.maestro" /tmp/shots .. -name '*-[0-9][0-9]-*.png' -not -path "$out/*" -exec cp -f {} "$out/" \;
for f in broker owner; do echo "== $f skipped steps"; grep -E "WARNED|FAILED|SKIPPED" "/tmp/$f.log" | head -15; done >> errors.txt
[ -n "$(ls ./*.png 2>/dev/null)" ] || { echo "== no pictures"; tail -20 /tmp/broker.log; find "$HOME/.maestro/tests" /tmp/shots -type f | head -20; } >> errors.txt
adb logcat -d '*:E' | grep -iE "ReactNativeJS|FATAL EXCEPTION" | cut -c1-200 | tail -20 >> errors.txt
exit 0

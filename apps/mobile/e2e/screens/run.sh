#!/usr/bin/env bash
# CI only: install the APK on the emulator and capture each flow. Keeps going past a failed flow; logs errors only.
out="$PWD/apps/mobile/e2e/screens/out"; rm -rf "$out"; mkdir -p "$out"
adb install -r apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk >/dev/null
export PATH="$HOME/.maestro/bin:$PATH"
cd "$out" || exit 1
for f in broker owner; do
  maestro test "../$f.yaml" > "/tmp/$f.log" 2>&1 || { echo "== $f failed" >> errors.txt; grep -iE "fail|error|not found|WARN" "/tmp/$f.log" | tail -15 >> errors.txt; }
done
adb logcat -d '*:E' | grep -iE "ReactNativeJS|FATAL EXCEPTION" | cut -c1-200 | tail -20 >> errors.txt
exit 0
